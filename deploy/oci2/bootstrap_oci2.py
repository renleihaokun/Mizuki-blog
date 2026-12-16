#!/usr/bin/env python3
"""One-time, idempotent bootstrap for oci2 automatic deployments."""

from __future__ import annotations

import argparse
import datetime as dt
import os
import pwd
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

SOURCE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE_DIR))

import mizuki_release as release  # noqa: E402

HELPER_TARGET = Path("/usr/local/sbin/mizuki-release")
GATEWAY_TARGET = Path("/usr/local/libexec/mizuki-deploy-gateway")
SUDOERS_TARGET = Path("/etc/sudoers.d/mizuki-deploy")
LOGROTATE_TARGET = Path("/etc/logrotate.d/mizuki-deploy")
DEPLOY_USER = "mizuki-deploy"
DEPLOY_HOME = Path("/home/mizuki-deploy")
AUTHORIZED_KEYS = DEPLOY_HOME / ".ssh" / "authorized_keys"
NGINX_ROOT_PATTERN = re.compile(
    r"(?m)^(\s*root\s+)/var/www/mizuki/?;(\s*(?:#.*)?)$"
)
NGINX_CURRENT_PATTERN = re.compile(
    r"(?m)^\s*root\s+/var/www/mizuki/current;\s*(?:#.*)?$"
)


def run(args: list[str], *, check: bool = True, input_text: str | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args,
        check=check,
        text=True,
        input=input_text,
        capture_output=True,
    )


def atomic_write(path: Path, content: str, mode: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, raw_temp = tempfile.mkstemp(prefix=f".{path.name}.", dir=str(path.parent))
    temp = Path(raw_temp)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(temp, mode)
        os.chown(temp, 0, 0)
        os.replace(temp, path)
    finally:
        if temp.exists():
            temp.unlink()


def install_file(source: Path, target: Path, mode: int) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, raw_temp = tempfile.mkstemp(prefix=f".{target.name}.", dir=str(target.parent))
    temp = Path(raw_temp)
    try:
        with source.open("rb") as src, os.fdopen(fd, "wb") as dst:
            shutil.copyfileobj(src, dst)
            dst.flush()
            os.fsync(dst.fileno())
        os.chmod(temp, mode)
        os.chown(temp, 0, 0)
        os.replace(temp, target)
    finally:
        if temp.exists():
            temp.unlink()


def ensure_user() -> pwd.struct_passwd:
    try:
        user = pwd.getpwnam(DEPLOY_USER)
        run(["usermod", "-p", "*", DEPLOY_USER])
        return user
    except KeyError:
        run(
            [
                "useradd",
                "--system",
                "--create-home",
                "--home-dir",
                str(DEPLOY_HOME),
                "--shell",
                "/bin/sh",
                "--comment",
                "Mizuki deployment gateway",
                DEPLOY_USER,
            ]
        )
        run(["usermod", "-p", "*", DEPLOY_USER])
        return pwd.getpwnam(DEPLOY_USER)


def install_authorized_key(public_key_file: Path, user: pwd.struct_passwd) -> None:
    raw = public_key_file.read_text(encoding="utf-8").strip()
    if not raw or "\n" in raw or "\r" in raw:
        raise RuntimeError("public key file must contain exactly one key line")
    if not raw.startswith(("ssh-ed25519 ", "ssh-rsa ", "ecdsa-sha2-")):
        raise RuntimeError("unsupported SSH public key format")

    with tempfile.NamedTemporaryFile("w", encoding="utf-8", delete=False) as handle:
        handle.write(raw + "\n")
        key_path = Path(handle.name)
    try:
        run(["ssh-keygen", "-lf", str(key_path)])
    finally:
        key_path.unlink(missing_ok=True)

    ssh_dir = DEPLOY_HOME / ".ssh"
    ssh_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chown(ssh_dir, user.pw_uid, user.pw_gid)
    os.chmod(ssh_dir, 0o700)
    restricted = (
        'restrict,command="/usr/local/libexec/mizuki-deploy-gateway" '
        f"{raw}\n"
    )
    fd, raw_temp = tempfile.mkstemp(prefix=".authorized_keys.", dir=str(ssh_dir))
    temp = Path(raw_temp)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(restricted)
            handle.flush()
            os.fsync(handle.fileno())
        os.chown(temp, user.pw_uid, user.pw_gid)
        os.chmod(temp, 0o600)
        os.replace(temp, AUTHORIZED_KEYS)
    finally:
        if temp.exists():
            temp.unlink()


def install_sudoers() -> None:
    content = (
        "mizuki-deploy ALL=(root) NOPASSWD: "
        "/usr/local/sbin/mizuki-release install *\n"
    )
    temp = SUDOERS_TARGET.with_name(f".{SUDOERS_TARGET.name}.tmp")
    atomic_write(temp, content, 0o440)
    try:
        run(["visudo", "-cf", str(temp)])
        os.replace(temp, SUDOERS_TARGET)
        os.chmod(SUDOERS_TARGET, 0o440)
        os.chown(SUDOERS_TARGET, 0, 0)
    finally:
        if temp.exists():
            temp.unlink()


def install_logrotate() -> None:
    content = (
        "/var/log/mizuki-deploy.log {\n"
        "    weekly\n"
        "    rotate 8\n"
        "    compress\n"
        "    delaycompress\n"
        "    missingok\n"
        "    notifempty\n"
        "    create 0600 root root\n"
        "}\n"
    )
    atomic_write(LOGROTATE_TARGET, content, 0o644)


def prepare_layout(config: release.ReleaseConfig) -> None:
    config.releases_dir.mkdir(mode=0o755, parents=True, exist_ok=True)
    config.metadata_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    config.temp_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    for path, mode in (
        (config.site_root, 0o755),
        (config.releases_dir, 0o755),
        (config.metadata_dir, 0o700),
        (config.state_root, 0o700),
        (config.temp_dir, 0o700),
    ):
        os.chown(path, 0, 0)
        os.chmod(path, mode)


def copy_current_site(source_root: Path, seed_dir: Path) -> None:
    seed_dir.mkdir(mode=0o755, parents=False, exist_ok=False)
    for entry in source_root.iterdir():
        if entry.name in release.RESERVED_SITE_ENTRIES or entry.name.startswith((".staging-", ".deploy-")):
            continue
        if entry.is_symlink():
            raise RuntimeError(f"refusing to migrate symlink from site root: {entry}")
        target = seed_dir / entry.name
        if entry.is_dir():
            shutil.copytree(entry, target, symlinks=True, copy_function=shutil.copy2)
        elif entry.is_file():
            shutil.copy2(entry, target)
        else:
            raise RuntimeError(f"refusing to migrate special file: {entry}")


def write_nginx_config(path: Path, text: str) -> None:
    stat_result = path.stat()
    atomic_write(path, text, stat_result.st_mode & 0o777)


def reload_nginx(attempts: int = 8) -> None:
    last_error = ""
    for index in range(attempts):
        result = run(["systemctl", "reload", "nginx"], check=False)
        if result.returncode == 0:
            return
        last_error = (result.stderr or result.stdout).strip()
        if index + 1 < attempts:
            time.sleep(2)
    raise RuntimeError(f"systemctl reload nginx failed: {last_error or 'unknown error'}")


def wait_healthy(manager: release.ReleaseManager) -> None:
    manager._wait_healthy()


def migrate_site(manager: release.ReleaseManager) -> None:
    config = manager.config
    nginx_path = config.nginx_conf
    if not nginx_path.is_file():
        raise RuntimeError(f"nginx site config not found: {nginx_path}")
    original_text = nginx_path.read_text(encoding="utf-8")

    current = manager._read_link_release(config.current_link)
    if current:
        release_dir = config.releases_dir / current
        manager._validate_release_dir(release_dir)
        if not NGINX_CURRENT_PATTERN.search(original_text):
            if not NGINX_ROOT_PATTERN.search(original_text):
                raise RuntimeError("nginx root is neither /var/www/mizuki nor current symlink")
            new_text = NGINX_ROOT_PATTERN.sub(r"\1/var/www/mizuki/current;\2", original_text)
            backup = Path(
                f"/var/backups/mizuki-nginx-pre-autodeploy-{dt.datetime.now(dt.timezone.utc):%Y%m%dT%H%M%SZ}"
            )
            backup.parent.mkdir(parents=True, exist_ok=True)
            atomic_write(backup, original_text, 0o600)
            write_nginx_config(nginx_path, new_text)
            try:
                manager._nginx_test()
                reload_nginx()
                wait_healthy(manager)
            except Exception:
                write_nginx_config(nginx_path, original_text)
                run(["systemctl", "reload", "nginx"], check=False)
                raise
        else:
            manager._nginx_test()
            wait_healthy(manager)
        return

    if not config.site_root.is_dir() or config.site_root.is_symlink():
        raise RuntimeError("site root is not a directory and has no current release")

    seed_name = f"legacy-{dt.datetime.now(dt.timezone.utc):%Y%m%dT%H%M%SZ}"
    seed_dir = config.releases_dir / seed_name
    copy_current_site(config.site_root, seed_dir)
    manager._normalize_tree(seed_dir)
    manager._validate_release_dir(seed_dir)
    manager._write_metadata(
        seed_name,
        {
            "release": seed_name,
            "commit": "pre-autodeploy",
            "digest": "legacy",
            "created_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        },
    )
    manager._atomic_symlink(config.current_link, seed_name)
    manager._atomic_symlink(config.previous_link, seed_name)

    if NGINX_CURRENT_PATTERN.search(original_text):
        new_text = original_text
    elif NGINX_ROOT_PATTERN.search(original_text):
        new_text = NGINX_ROOT_PATTERN.sub(r"\1/var/www/mizuki/current;\2", original_text)
    else:
        raise RuntimeError("nginx root is neither /var/www/mizuki nor current symlink")

    backup = Path(
        f"/var/backups/mizuki-nginx-pre-autodeploy-{dt.datetime.now(dt.timezone.utc):%Y%m%dT%H%M%SZ}"
    )
    backup.parent.mkdir(parents=True, exist_ok=True)
    atomic_write(backup, original_text, 0o600)
    write_nginx_config(nginx_path, new_text)
    try:
        manager._nginx_test()
        reload_nginx()
        wait_healthy(manager)
    except Exception:
        write_nginx_config(nginx_path, original_text)
        run(["systemctl", "reload", "nginx"], check=False)
        for link in (config.current_link, config.previous_link):
            try:
                if link.is_symlink():
                    link.unlink()
            except OSError:
                pass
        raise

    for entry in list(config.site_root.iterdir()):
        if entry.name in release.RESERVED_SITE_ENTRIES:
            continue
        if entry.is_dir() and not entry.is_symlink():
            shutil.rmtree(entry)
        else:
            entry.unlink()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public-key-file", required=True, type=Path)
    args = parser.parse_args()

    if not release.is_root():
        print("bootstrap must run as root", file=sys.stderr)
        return 1

    config = release.default_config()
    user = ensure_user()
    install_file(SOURCE_DIR / "mizuki_release.py", HELPER_TARGET, 0o755)
    install_file(SOURCE_DIR / "mizuki_deploy_gateway.py", GATEWAY_TARGET, 0o755)
    install_authorized_key(args.public_key_file, user)
    install_sudoers()
    install_logrotate()
    prepare_layout(config)

    manager = release.ReleaseManager(config)
    migrate_site(manager)
    manager.status()
    print("oci2 deployment bootstrap complete")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())