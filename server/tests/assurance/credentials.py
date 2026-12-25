"""Permission regression checks. No mail, no network, no real secrets."""
import os
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

notifier = Path(__file__).resolve().parents[2] / "ops/fmm-notify"
module = runpy.run_path(str(notifier))
read = module["load_private"]
allow = module["credential_mount"]
assert os.name == "posix"
with TemporaryDirectory() as d:
    config = Path(d) / "notifications.json"
    config.write_text('{"enabled":false}')
    config.chmod(0o600)
    assert read(config, True, credential=True) == {"enabled": False}
    for perms in (0o640, 0o440, 0o444, 0o666):
        config.chmod(perms)
        for flag in (False, True):
            with patch.dict(os.environ, CREDENTIALS_DIRECTORY=d):
                try:
                    read(config, True, credential=flag)
                except ValueError:
                    continue
                raise AssertionError("ordinary group-readable file accepted")
    link = Path(d) / "blind"
    link.symlink_to(config)
    try:
        read(link, True, credential=True)
    except OSError:
        pass
    else:
        raise AssertionError("symlink accepted")

root = Path("/run/credentials/fmm-notify.service")
f = root / "notifications.json"
cred = SimpleNamespace(st_uid=0, st_gid=0, st_mode=0o100440)
parent = SimpleNamespace(st_uid=0, st_gid=0, st_mode=0o40550)
with patch.dict(os.environ, CREDENTIALS_DIRECTORY=str(root)), \
     patch.object(Path, "stat", return_value=parent), \
     patch.object(Path, "resolve", return_value=root), \
     patch("os.fstatvfs", return_value=SimpleNamespace(f_flag=os.ST_RDONLY)) as fs:
    assert allow(f, 11, cred)
    assert not allow(root / ".delivery", 11, cred)
    assert not allow(Path("/tmp/credentials/notifications.json"), 11, cred)
    for attr, wrong in [("st_uid", 2), ("st_gid", 2), ("st_mode", 0o100444)]:
        with patch.object(cred, attr, wrong):
            assert not allow(f, 11, cred)
    with patch.object(parent, "st_mode", 0o40770):
        assert not allow(f, 11, cred)
    fs.return_value.f_flag = 0
    assert not allow(f, 11, cred)
print("OK private file, ACL read-only mount, mode, owner, path, symlink and writable mount checks")
