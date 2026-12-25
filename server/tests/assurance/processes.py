"""Isolated Linux system test, with a real SIGKILL and a local TLS mail receiver.
The program never reads deployment settings, an existing DB or mail password.
Run via python3 -I in a container without an external network interface.
"""
from contextlib import closing
from datetime import datetime
import email
from email.policy import default
import json
import os
from pathlib import Path
import runpy
import secrets
import signal
import socket
import socketserver
import ssl
import subprocess
import sys
import tempfile
from threading import Thread
import time
import queue

BIN = str(Path(sys.argv[1]).resolve())
OPS = Path(__file__).resolve().parents[2] / "ops"
PY = [sys.executable, "-I"]
RECEIVED = queue.Queue()
T0 = time.monotonic


def save(path, value):
    path.write_text(json.dumps(value))
    path.chmod(0o600)


def wait_for(fn, label, timeout=10):
    deadline = T0() + timeout
    while T0() < deadline:
        if fn():
            return
        time.sleep(.05)
    raise AssertionError(label)


def port():
    with closing(socket.socket()) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class LocalTLS(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def get_request(self):
        raw, addr = super().get_request()
        assert addr[0] == "127.0.0.1"
        raw.settimeout(5)
        return self.context.wrap_socket(raw, server_side=True), addr


class Mail(socketserver.StreamRequestHandler):
    def handle(self):
        self.wfile.write(b"220 test ESMTP\r\n")
        logged_in = False
        for cmd in self.rfile:
            if cmd.startswith(b"ehlo "):
                self.wfile.write(b"250-loopback\r\n250 AUTH PLAIN\r\n")
            elif cmd.startswith(b"AUTH PLAIN "):
                import base64
                raw = base64.b64decode(cmd.split()[2])
                logged_in = raw.split(b"\x00")[1:] == [b"fixture@example.invalid", self.server.secret.encode()]
                self.wfile.write(b"235 ok\r\n" if logged_in else b"535 rejected\r\n")
            elif logged_in and cmd.lower() in (b"mail from:<fixture@example.invalid>\r\n",
                                               b"rcpt to:<monitor@example.invalid>\r\n"):
                self.wfile.write(b"250 ok\r\n")
            elif logged_in and cmd.lower() == b"data\r\n":
                self.wfile.write(b"354 send\r\n")
                data = bytearray()
                for part in self.rfile:
                    if part == b".\r\n":
                        break
                    data.extend(part)
                    assert len(data) < 16384
                msg = email.message_from_bytes(bytes(data), policy=default)
                assert msg["To"] == "monitor@example.invalid"
                assert msg["From"] == "fixture@example.invalid"
                assert self.server.secret not in msg.get_content()
                RECEIVED.put((T0(), str(msg["Subject"]), msg.get_content()))
                self.wfile.write(b"250 local test accepted\r\n")
            elif cmd.lower() == b"quit\r\n":
                self.wfile.write(b"221 closing\r\n")
                break
            else:
                self.wfile.write(b"500 unsupported\r\n")


def received(t, title, timeout=12):
    at, subject, text = RECEIVED.get(timeout=timeout)
    assert title in subject and "北京时间" in text, subject
    assert "fixture" not in text and "私有" not in text
    return round((at-t)*1000)


def run(root):
    cert = root / "cert.pem"
    key = root / "key.pem"
    cnf = root / "tls.cnf"
    cnf.write_text("[req]\ndistinguished_name=dn\n[dn]\n")
    cmd = ["openssl", "req", "-new", "-newkey", "rsa:2048", "-nodes", "-x509", "-days", "3",
           "-keyout", str(key), "-out", str(cert), "-subj", "/CN=127.0.0.1",
           "-config", str(cnf), "-addext", "subjectAltName=IP:127.0.0.1"]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    local = LocalTLS(("127.0.0.1", 0), Mail)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    local.context = context
    local.secret = secrets.token_hex(15)
    thread = Thread(target=local.serve_forever, daemon=True)
    thread.start()
    config = root / "mail.conf"
    smtp = {"host": "127.0.0.1", "port": local.server_address[1], "testCA": str(cert),
            "from": "fixture@example.invalid", "to": "monitor@example.invalid", "password": local.secret}
    save(config, {"enabled": True, "smtp": smtp})
    db = root / "world.sqlite"
    stored = root / "notices"
    stored.mkdir()
    runtime = root / "emergency"
    hold = root / "hold"
    monitor = PY + [OPS / "fmm-watch", "--db", db, "--runtime", runtime, "--hold", hold]
    mailer = PY + [OPS / "fmm-notify", "--config", config, "--local-test"]
    spool = ["--directory", stored, "--runtime", runtime]
    notify = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
    notify.bind(str(root / "notify.sock"))
    notify.settimeout(7)
    env = {"PATH": os.environ["PATH"], "FMM_DB": str(db), "FMM_CLIENT_ORIGINS": "http://localhost:4390",
           "FMM_BIND": "127.0.0.1", "PORT": str(port()), "NOTIFY_SOCKET": str(root / "notify.sock")}
    if os.getenv("LD_LIBRARY_PATH"):
        env["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH"]
    jobs = []
    result = {}
    health = {}
    for lane in ("watch", "mail"):
        beat = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
        beat.bind(str(root / (lane + ".sock")))
        beat.settimeout(6)
        health[lane] = beat

    def launch(cmd, environment=None):
        if not environment:
            lane = "watch" if cmd == monitor else "mail"
            environment = dict(os.environ, WATCHDOG_USEC="12000000", NOTIFY_SOCKET=str(root / (lane + ".sock")))
        proc = subprocess.Popen(cmd, env=environment, stdin=subprocess.DEVNULL)
        jobs.append(proc)
        return proc

    def overhead(jobs_by_name):
        # Measure sidecars only. Full systemd (and its systemctl child) is
        # not available in the network-isolated QA container.
        def usage(job):
            process = Path("/proc") / str(job.pid)
            stat = (process / "stat").read_text().split(') ', 1)[1].split()
            cpu = (int(stat[11])+int(stat[12])) / os.sysconf("SC_CLK_TCK")
            resident = int((process / "statm").read_text().split()[1]) * os.sysconf("SC_PAGESIZE")
            return cpu, resident
        begin = T0()
        before = {key: usage(job)[0] for key, job in jobs_by_name.items()}
        time.sleep(12)
        report = {"windowSec": round(T0() - begin, 2)}
        for key, job in jobs_by_name.items():
            cpu, rss = usage(job)
            report[key] = {"cpuCorePct": round(100*(cpu-before[key])/(T0()-begin), 3),
                           "rssMiB": round(rss / 1048576, 3)}
        return report

    def status():
        try:
            return json.loads((runtime / ".sentry").read_text()).get("mode")
        except (FileNotFoundError, ValueError):
            return None

    def start():
        game = launch([BIN, "serve"], env)
        expires = T0() + 8
        while T0() < expires:
            if notify.recv(512).startswith(b"READY=1"):
                return game
        raise AssertionError("no readiness notification")

    def end(job, hard=False):
        if hard:
            job.kill()
        else:
            job.terminate()
        assert job.wait(12) == (-9 if hard else 0)

    try:
        # The dry path sends nothing, even with configured mail and payload injection.
        for n in range(4):
            save(stored / f"test{n}.json", {"at": int(time.time()*1000), "severity": "warning",
                 "condition": {"level": 2, "raw": "私有", "observed": {"cpu": 2}}})
        dry = subprocess.check_output(mailer + ["--directory", stored])
        assert json.loads(dry)["count"] == 4 and RECEIVED.empty()
        # First boot with a broken/missing monitor, while the sender alone
        # rewrites its heartbeat. Directory mtimes cannot detect this failure.
        cold = root / "cold"
        cold.mkdir()
        t = T0()
        orphan = launch(mailer + ["--directory", root / "absent", "--runtime", cold, "--watch", "--send"])
        result["noInitialMonitorMs"] = received(t, "独立监控未响应", 23)
        assert 15000 <= result["noInitialMonitorMs"] <= 23000
        assert health["mail"].recv(128) == b"WATCHDOG=1"
        orphan.terminate()
        assert orphan.wait(6) == -signal.SIGTERM
        session = start()
        watch = launch(monitor)
        wait_for(lambda: status() == "healthy", "no independent monitor")
        assert health["watch"].recv(128) == b"WATCHDOG=1"
        result["sidecarWatchdogs"] = 2
        def drain(sock):
            while True:
                try:
                    if sock.recv(128) != b"WATCHDOG=1":
                        raise AssertionError('unexpected watchdog payload')
                except TimeoutError:
                    continue
                except OSError:
                    return
        for beat in health.values():
            Thread(target=drain, args=(beat,), daemon=True).start()
        mail = launch(mailer + spool + ["--watch", "--send"])
        assert len({watch.pid, session.pid, mail.pid}) == 3
        _, title, text = RECEIVED.get(timeout=6)
        assert "预警" in title and "合并 4 条" in text and "私有" not in text
        assert notify.recv(512).startswith(b"WATCHDOG=1")
        assert notify.recv(512).startswith(b"WATCHDOG=1")
        assert (runtime / ".sentry").stat().st_mode & 0o077 == 0
        gen = json.loads(Path(str(db)+".generation").read_text())
        assert not gen["clean"]
        result["localIdle"] = overhead({"watch": watch, "mail": mail})
        assert RECEIVED.empty()
        # A read-only/full ordinary disk must not block the emergency spool.
        stored.rmdir() if not list(stored.iterdir()) else stored.rename(root / "inactive")
        stored.write_text("simulate unwritable main log volume")
        t = T0()
        end(session, True)
        result["killToLocalEmailMs"] = received(t, "紧急告警")
        assert watch.poll() is None and mail.poll() is None
        assert status() == "unavailable"
        t = T0()
        session = start()
        result["restartToRecoveryEmailMs"] = received(t, "已恢复")
        assert status() == "healthy"
        stored.unlink()
        stored.mkdir()
        # Whole game process suspended, including all in-process watchdog threads.
        t = T0()
        session.send_signal(signal.SIGSTOP)
        result["freezeToLocalEmailMs"] = received(t, "紧急告警")
        t = T0()
        session.send_signal(signal.SIGCONT)
        result["unfreezeToEmailMs"] = received(t, "已恢复")
        # A whole restart can fit between polls; the previous generation is persisted.
        t = T0()
        end(session, True)
        session = start()
        result["fastRestartToWarningMs"] = received(t, "紧急告警")
        result["fastRestartToRecoveryMs"] = received(t, "已恢复")
        # Killing the notification process cannot stop the monitor. Advance only
        # the fixture's last delivery heartbeat past the 45-second tolerance.
        wait_for(lambda: (runtime / ".sender").exists(), "no sender heartbeat")
        # SMTP acceptance can precede unlinking the acknowledged notice.
        # Inject a separate sender failure only after this delivery is durable.
        wait_for(lambda: not list(runtime.glob("*.json")), "mail delivery not acknowledged")
        end(mail, True)
        save(runtime / ".sender", {"beat": int(time.time()) - 47})
        wait_for(lambda: json.loads((runtime / ".sentry").read_text()).get("senderLost"),
                 "missed sender outage")
        t = T0()
        mail = launch(mailer + spool + ["--watch", "--send"])
        result["queuedSenderLossMs"] = received(t, "告警投递进程中断")
        result["senderRestoredMs"] = received(t, "告警投递进程恢复")
        end(session)
        wait_for(lambda: status() == "held", "normal exit incorrectly classified")
        time.sleep(4)
        assert RECEIVED.empty()
        result["plannedStopFalsePositives"] = 0
        hold.touch()
        assert watch.poll() is None and mail.poll() is None
        # Sender must also detect an independently stopped monitoring process.
        watch.terminate()
        watch.wait(5)
        t = T0()
        result["watchLossMs"] = received(t, "独立监控未响应", 20)
        watch = launch(monitor)
        result["watchRecoveryMs"] = received(T0(), "独立监控恢复")
        assert RECEIVED.empty()
        verify = runpy.run_path(str(OPS / "fmm-recover"))["eligible"]
        info = {"ActiveState": "failed", "UnitFileState": "enabled", "Result": "start-limit-hit",
                "StateChangeTimestampMonotonic": 1}
        for date, on, held, expected in [(datetime(2026, 12, 31, 23, 58), True, False, "festival"),
                                       (datetime(2027, 1, 1, 0, 2), True, False, "festival"),
                                       (datetime.now(), True, True, "operator"),
                                       (datetime.now(), False, False, "operator"),
                                       (datetime(2027, 1, 1, 0, 4), True, False, "eligible")]:
            assert verify(info, date, 200000000, on, held, 0) == expected
        assert verify(dict(info, ActiveState="inactive"), date, 200000000, True, False, 0) != "eligible"
        assert verify(dict(info, UnitFileState="disabled"), date, 200000000, True, False, 0) == "disabled"
        assert verify(info, date, 200000000, True, False, 199999999) == "cooldown"
        print("OK independent game/monitor/sender & out-of-band local TLS", json.dumps(result), flush=True)
    finally:
        for job in jobs[::-1]:
            if job.poll() is None:
                job.kill()
                job.wait(5)
        local.shutdown()
        local.server_close()
        for beat in health.values():
            beat.close()
        notify.close()


os.umask(0o077)
with tempfile.TemporaryDirectory(prefix="fmm-process-check-") as root:
    run(Path(root))
