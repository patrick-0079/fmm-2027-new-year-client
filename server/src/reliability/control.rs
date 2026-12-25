//! A separate bounded local control plane. Never shares the game listener
//! or hub lock, including during a hung Tokio task.
use super::*;
use std::{
    io::{Read, Write},
    net::Shutdown,
    os::unix::{
        fs::{FileTypeExt, PermissionsExt},
        net::{UnixListener, UnixStream},
    },
};
fn path(db: &Path) -> PathBuf {
    db.with_added_extension("guard.sock")
}
pub fn cli(db: &Path, args: &[String]) -> Result<()> {
    let follow = args == ["live"];
    let cmd = if follow {
        "status".into()
    } else {
        args.join(" ")
    };
    ensure!(
        cmd.len() <= 96 && !cmd.is_empty(),
        "guard status|live|threads|rooms|db|network|events|timeline|backup|recover|protect auto|observe|0..5"
    );
    loop {
        let mut stream = UnixStream::connect(path(db)).context("本机游戏服务未就绪")?;
        stream.set_read_timeout(Some(Duration::from_secs(3)))?;
        stream.write_all(cmd.as_bytes())?;
        stream.shutdown(Shutdown::Write)?;
        let mut bytes = vec![];
        stream.take(4 * 1024 * 1024).read_to_end(&mut bytes)?;
        let reply: Value = serde_json::from_slice(&bytes)?;
        ensure!(reply["ok"] == true, "无效管理命令或服务暂忙");
        println!("{}", serde_json::to_string_pretty(&reply["result"])?);
        if !follow {
            break;
        }
        thread::sleep(Duration::from_secs(1))
    }
    Ok(())
}
fn answer(s: &Runtime, command: &str) -> Option<Value> {
    let status = || s.snapshot.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let key = command.split_whitespace().collect::<Vec<_>>();
    let data = match key.as_slice() {
        ["status"] if settings().mode == Mode::Off => {
            json!({"version":VERSION,"monitoring":false,"watchdog":true})
        }
        ["status"] => status(),
        ["threads"] => {
            let v = status();
            json!({"cpu":v["host"]["cpu"],"worker":v["worker"],"log":v["log"],"db":v["db"]})
        }
        ["network"] => {
            let v = status();
            json!({"device":v["host"]["network"],"ws":v["ws"]})
        }
        ["rooms"] => status()["gauges"].clone(),
        ["db"] => {
            let v = status();
            json!({"writer":v["db"],"io":v["host"]["io"],"maintenance":v["maintenance"],"archive":v["archive"]})
        }
        ["events"] => json!(&*s.events.lock().unwrap_or_else(|e| e.into_inner())),
        ["timeline"] => json!(&*s.timeline.lock().unwrap_or_else(|e| e.into_inner())),
        ["protect", mode] if settings().mode != Mode::Off => {
            let directive = match *mode {
                "auto" => AUTO,
                "observe" => OBSERVE,
                _ => mode.parse::<u8>().ok().filter(|n| *n <= 5)?,
            };
            let prior = s.manual.swap(directive, Ordering::AcqRel);
            event(
                "audit",
                "operator.policy",
                json!({"previous":prior,"requested":directive}),
            );
            json!({"accepted":true,"at":crate::now(),"nextSampleMs":1000})
        }
        ["backup"] | ["recover"] if settings().mode != Mode::Off => {
            let backup = key[0] == "backup";
            (if backup { &s.backup } else { &s.recover }).store(true, Ordering::Release);
            event(
                "audit",
                "operator.request",
                json!({"task":if backup{"backup"}else{"recheck"}}),
            );
            json!({"accepted":true})
        }
        _ => return None,
    };
    Some(data)
}
fn request(runtime: &Runtime, mut stream: UnixStream) -> Result<()> {
    stream.set_read_timeout(Some(Duration::from_millis(300)))?;
    stream.set_write_timeout(Some(Duration::from_secs(1)))?;
    let mut buf = String::new();
    (&mut stream).take(97).read_to_string(&mut buf)?;
    let result = if buf.len() > 96 {
        None
    } else {
        answer(runtime, &buf)
    };
    let response = json!({"ok":result.is_some(),"result":result});
    stream.write_all(&serde_json::to_vec(&response)?)?;
    Ok(())
}
pub fn start(runtime: Arc<Runtime>) -> Result<thread::JoinHandle<()>> {
    let socket = path(&runtime.db);
    if let Ok(file) = fs::symlink_metadata(&socket) {
        ensure!(file.file_type().is_socket(), "监控命令套接字路径被占用");
        fs::remove_file(&socket)?;
    }
    let listener = UnixListener::bind(&socket)?;
    fs::set_permissions(&socket, fs::Permissions::from_mode(0o600))?;
    listener.set_nonblocking(true)?;
    Ok(thread::Builder::new()
        .name("fmm-control".into())
        .spawn(move || {
            let _exit = TaskGuard(&runtime, "control");
            while !runtime.done.load(Ordering::Acquire) {
                match listener.accept() {
                    Ok((stream, _)) => {
                        let _ = request(&runtime, stream);
                    }
                    Err(_) => thread::park_timeout(Duration::from_millis(100)),
                }
            }
            let _ = fs::remove_file(socket);
        })?)
}
