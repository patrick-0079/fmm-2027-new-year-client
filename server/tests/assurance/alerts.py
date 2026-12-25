"""Run against only temporary files and loopback HTTP / HTTPS receivers."""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import json
import os
from pathlib import Path
import secrets
import socket
import ssl
import sys
import subprocess
import time
import tempfile
from threading import Thread, Event

NOTIFY = Path(__file__).resolve().parents[2] / 'ops/fmm-notify'
results = []
heads = []
mode = 'healthy'
blocked = Event()
first_attempt = True


def write(path, data):
    path.write_text(json.dumps(data))
    path.chmod(0o600)


def wait(check, seconds=8):
    expires = time.monotonic()+seconds
    while time.monotonic() < expires:
        if check():
            return
        time.sleep(.02)
    raise AssertionError('local notification not received')


def launch(server):
    Thread(target=server.serve_forever, daemon=True).start()
    return '127.0.0.1:'+str(server.server_port)


class Receiver(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def finish_with(self, code):
        try:
            self.send_response(code)
            self.end_headers()
        except OSError:
            pass

    def do_HEAD(self):
        heads.append((self.path, self.headers['Origin']))
        self.send_response(204)
        self.send_header('X-FMM-Protocol', 'fmm-v5' if mode=='healthy' else 'not-the-protocol')
        self.end_headers()

    def do_POST(self):
        global first_attempt
        assert self.path=='/queue'
        value = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert set(value) == {'source', 'severity', 'signals', 'count', 'at', 'level'}
        assert 'playerSecret' not in str(value)
        results.append(value)
        if mode=='retry' and first_attempt:
            first_attempt = False
            self.finish_with(503)
        elif mode=='block' and value['signals']==['cpu']:
            blocked.set()
            time.sleep(5)
            self.finish_with(504)
        elif mode=='refused':
            self.finish_with(400)
        else:
            self.finish_with(204)


def tls_server(root, days):
    cert = root / ('cert'+str(days)+'.pem')
    key = root / 'key.pem'
    cnf = root / 'tls.cnf'
    cnf.write_text('[req]\ndistinguished_name=dn\n[dn]\n')
    cmd = ['openssl','req','-new','-newkey','rsa:2048','-nodes','-x509','-days',str(days),
           '-keyout',str(key),'-out',str(cert),'-subj','/CN=127.0.0.1','-config',str(cnf),
           '-addext','subjectAltName=IP:127.0.0.1']
    subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    target = ThreadingHTTPServer(('127.0.0.1',0),Receiver)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert,key)
    target.socket = ctx.wrap_socket(target.socket,server_side=True)
    return target, 'https://'+launch(target), cert


def run(d):
    global mode
    collector = ThreadingHTTPServer(('127.0.0.1',0),Receiver)
    hook = 'http://'+launch(collector)+'/queue'
    fresh, url, cert = tls_server(d,3)
    short, renewal, expiring = tls_server(d,1)
    env = dict(os.environ, SSL_CERT_FILE=str(cert))
    cfg, queue, emergency = d/'cfg',d/'notices',d/'emergency'
    queue.mkdir()
    emergency.mkdir()
    config = {'enabled':True,'probe':url,'origin':url,'webhook':hook}
    write(cfg,config)
    cmd=[sys.executable,'-I',str(NOTIFY),'--local-test','--config',cfg,'--directory',queue]

    def invoke(*flags, rc=0):
        out=subprocess.run(cmd+list(flags),capture_output=True,timeout=15,env=env)
        assert out.returncode==rc, out.stderr
        assert b'playerSecret' not in out.stdout+out.stderr

    def ordinary(name):
        write(queue/name, {'at':int(time.time()*1000),'severity':'warning',
            'condition':{'level':2,'observed':{'cpu':2},'raw':'playerSecret'}})
    send = ['--send','--probe']
    invoke('--probe')
    assert not results and not heads
    invoke(*send)
    assert heads==[('/api/login',url)] and not results
    mode = 'protocol'
    invoke(*send)
    invoke(*send)
    assert len(results)==1 and results[0]['signals']==['protocol']
    mode = 'healthy'
    invoke(*send)
    assert results[-1]['severity']=='resolved'
    write(cfg,dict(config,probe=renewal))
    env['SSL_CERT_FILE']=str(expiring)
    invoke(*send)
    assert results[-1]['severity']=='warning' and results[-1]['signals']==['certificate']
    env['SSL_CERT_FILE']=str(cert)
    invoke(*send)
    assert results[-1]['severity']=='critical' and results[-1]['signals']==['certificate']
    short.shutdown()
    short.server_close()
    invoke(*send)
    assert results[-1]['signals']==['unreachable']
    write(cfg,config)
    invoke(*send)
    assert results[-1]['severity']=='resolved'
    assert len(results)==6
    # Reject destinations that cannot be a numeric local test fixture.
    write(cfg,dict(config,webhook='https://example.invalid'))
    invoke('--send',rc=1)
    write(cfg,dict(config,enabled=False))
    invoke('--send',rc=1)
    write(cfg,config)
    cfg.chmod(0o644)
    invoke('--send',rc=1)
    cfg.chmod(0o600)
    results.clear()
    mode='retry'
    for n in range(7):
        ordinary(str(n)+'.json')
    invoke('--send')
    assert len(results)==2 and results[-1]['count']==7 and not list(queue.glob('*.json'))
    mode='refused'
    ordinary('once.json')
    invoke('--send',rc=1)
    invoke('--send')
    assert len(results)==3 and (queue/'once.json').exists()
    assert json.loads((queue/'.delivery').read_text())['delay']==30
    (queue/'.delivery').unlink()
    mode='block'
    write(emergency/'.sentry', {'beat':int(time.time())})
    worker=subprocess.Popen(cmd+['--send','--watch','--runtime',emergency],env=env)
    try:
        assert blocked.wait(5)
        start=time.monotonic()
        write(emergency/'fatal.json', {'at':int(time.time()*1000),'category':'availability',
             'severity':'critical','condition':{'level':0,'availability':'crashed'}})
        wait(lambda:any(v['signals']==['crashed'] for v in results),4)
        latency=round((time.monotonic()-start)*1000)
        assert (queue/'once.json').exists()
        assert latency<3900
        print('OK local probe TLS, protocol alarms, disabled delivery, inaccessible spool, merge, retries, emergency bypass',
              json.dumps({'probeTransitions':6,'blockedOrdinaryLaneCriticalMs':latency}))
    finally:
        worker.terminate()
        worker.wait(5)
        fresh.shutdown()
        fresh.server_close()
        collector.shutdown()
        collector.server_close()


os.umask(0o077)
with tempfile.TemporaryDirectory(prefix='fmm-alerts-') as tmp:
    run(Path(tmp))
