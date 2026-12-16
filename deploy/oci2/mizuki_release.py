#!/usr/bin/env python3
"""Atomic static-site release manager for the oci2 deployment target."""

from __future__ import annotations

import argparse
import contextlib
import dataclasses
import datetime as dt
import hashlib
import hmac
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path
from typing import BinaryIO, Callable, Iterator, Optional, Sequence

try:
    import fcntl
except ImportError:  # pragma: no cover - Windows development hosts
    fcntl = None  # type: ignore[assignment]

try:
    import msvcrt
except ImportError:  # pragma: no cover - POSIX hosts
    msvcrt = None  # type: ignore[assignment]

COMMIT_RE = re.compile(r"^[0-9a-f]{40}$")
DIGEST_RE = re.compile(r"^[0-9a-f]{64}$")
REQUIRED_FILES = ("index.html", "404.html")
SITEMAP_RE = re.compile(r"^sitemap(?:-\d+)?\.xml$")
RESERVED_SITE_ENTRIES = {
    "releases",
    "metadata",
    "current",
    "previous",
}
O_NOFOLLOW = getattr(os, "O_NOFOLLOW", 0)


class DeployError(RuntimeError):
    """Expected deployment failure with a safe user-facing message."""


@dataclasses.dataclass(frozen=True)
class ReleaseConfig:
    site_root: Path
    state_root: Path
    lock_path: Path
    log_path: Path
    nginx_conf: Path
    nginx_bin: str = "/usr/sbin/nginx"
    curl_bin: str = "/usr/bin/curl"
    site_host: str = "6.blog.haokun.me"
    keep_releases: int = 5
    max_archive_bytes: int = 512 * 1024 * 1024
    max_extracted_bytes: int = 2 * 1024 * 1024 * 1024
    max_files: int = 20_000
    health_retries: int = 8
    health_delay: float = 2.0
    lock_timeout: float = 120.0

    @property
    def releases_dir(self) -> Path:
        return self.site_root / "releases"

    @property
    def metadata_dir(self) -> Path:
        return self.site_root / "metadata"

    @property
    def current_link(self) -> Path:
        return self.site_root / "current"

    @property
    def previous_link(self) -> Path:
        return self.site_root / "previous"

    @property
    def temp_dir(self) -> Path:
        return self.state_root / "tmp"


def default_config() -> ReleaseConfig:
    return ReleaseConfig(
        site_root=Path("/var/www/mizuki"),
        state_root=Path("/var/lib/mizuki-deploy"),
        lock_path=Path("/run/lock/mizuki-deploy.lock"),
        log_path=Path("/var/log/mizuki-deploy.log"),
        nginx_conf=Path("/etc/nginx/sites-available/mizuki"),
    )


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def is_root() -> bool:
    return hasattr(os, "geteuid") and os.geteuid() == 0


def _short_error(value: str, limit: int = 500) -> str:
    text = " ".join((value or "").split())
    return text if len(text) <= limit else f"{text[:limit]}..."


def local_health_check(
    config: ReleaseConfig,
    *,
    run: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
) -> tuple[bool, str]:
    """Check HTTPS and HTTP redirect locally over IPv6 loopback."""

    https_cmd = [
        config.curl_bin,
        "--noproxy",
        "*",
        "--silent",
        "--show-error",
        "--fail",
        "--max-time",
        "5",
        "--resolve",
        f"{config.site_host}:443:[::1]",
        f"https://{config.site_host}/",
    ]
    try:
        https = run(
            https_cmd,
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        return False, f"HTTPS probe could not run: {exc}"
    if https.returncode != 0:
        detail = _short_error(https.stderr or https.stdout)
        return False, f"HTTPS probe failed: {detail or f'exit {https.returncode}'}"

    probe_path = "/__mizuki_deploy_probe__?x=1&y=2"
    expected_redirect = f"https://{config.site_host}{probe_path}"
    http_cmd = [
        config.curl_bin,
        "--noproxy",
        "*",
        "--silent",
        "--show-error",
        "--max-time",
        "5",
        "--output",
        os.devnull,
        "--write-out",
        "%{http_code}\n%{redirect_url}",
        "--header",
        f"Host: {config.site_host}",
        f"http://[::1]{probe_path}",
    ]
    try:
        http = run(
            http_cmd,
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        return False, f"HTTP redirect probe could not run: {exc}"
    if http.returncode != 0:
        detail = _short_error(http.stderr or http.stdout)
        return False, f"HTTP redirect probe failed: {detail or f'exit {http.returncode}'}"
    lines = http.stdout.splitlines()
    code = lines[0].strip() if lines else ""
    redirect = lines[1].strip() if len(lines) > 1 else ""
    if code != "301" or redirect != expected_redirect:
        return (
            False,
            f"HTTP redirect probe returned {code or 'no status'} -> "
            f"{redirect or 'no location'}",
        )
    return True, "local IPv6 HTTPS 200 and HTTP 301 verified"


class ReleaseManager:
    def __init__(
        self,
        config: ReleaseConfig,
        *,
        health_check: Optional[Callable[[], tuple[bool, str]]] = None,
        runner: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
        sleep: Callable[[float], None] = time.sleep,
        now: Callable[[], dt.datetime] = utc_now,
        enforce_root: bool = True,
    ) -> None:
        self.config = config
        self.enforce_root = enforce_root
        self._health_check = health_check
        self._runner = runner
        self._sleep = sleep
        self._now = now

    def _audit(self, action: str, status: str, **fields: object) -> None:
        record = {
            "timestamp": self._now().isoformat(),
            "action": action,
            "status": status,
            **fields,
        }
        try:
            self.config.log_path.parent.mkdir(parents=True, exist_ok=True)
            fd = os.open(
                str(self.config.log_path),
                os.O_APPEND | os.O_CREAT | os.O_WRONLY,
                0o600,
            )
            try:
                payload = json.dumps(record, ensure_ascii=False, sort_keys=True) + "\n"
                os.write(fd, payload.encode("utf-8"))
            finally:
                os.close(fd)
        except OSError:
            # Logging must not hide the actual deployment result.
            pass

    def _ensure_layout(self) -> None:
        self.config.site_root.mkdir(parents=True, exist_ok=True)
        self.config.releases_dir.mkdir(mode=0o755, exist_ok=True)
        self.config.metadata_dir.mkdir(mode=0o700, exist_ok=True)
        self.config.temp_dir.mkdir(parents=True, mode=0o700, exist_ok=True)
        if is_root():
            for path, mode in (
                (self.config.releases_dir, 0o755),
                (self.config.metadata_dir, 0o700),
                (self.config.state_root, 0o700),
                (self.config.temp_dir, 0o700),
            ):
                os.chmod(path, mode)
                os.chown(path, 0, 0)

    @staticmethod
    def _try_lock(fd: int) -> None:
        if fcntl is not None:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return
        if msvcrt is not None:
            if os.fstat(fd).st_size == 0:
                os.write(fd, b"\0")
                os.fsync(fd)
            os.lseek(fd, 0, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
            return
        raise DeployError("file locking is unavailable on this platform")

    @staticmethod
    def _unlock(fd: int) -> None:
        if fcntl is not None:
            fcntl.flock(fd, fcntl.LOCK_UN)
            return
        if msvcrt is not None:
            os.lseek(fd, 0, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)

    @contextlib.contextmanager
    def _deploy_lock(self) -> Iterator[None]:
        self.config.lock_path.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(
            str(self.config.lock_path),
            os.O_CREAT | os.O_RDWR,
            0o600,
        )
        deadline = time.monotonic() + self.config.lock_timeout
        acquired = False
        try:
            while True:
                try:
                    self._try_lock(fd)
                    acquired = True
                    break
                except (BlockingIOError, OSError):
                    if time.monotonic() >= deadline:
                        raise DeployError("another deployment is still running")
                    self._sleep(0.1)
            yield
        finally:
            try:
                if acquired:
                    self._unlock(fd)
            finally:
                os.close(fd)

    def _read_link_release(self, link: Path) -> Optional[str]:
        try:
            if not link.is_symlink():
                return None
            target = Path(os.readlink(link))
        except OSError:
            return None
        resolved = target if target.is_absolute() else (link.parent / target)
        try:
            resolved_parent = resolved.parent.resolve(strict=True)
            releases_dir = self.config.releases_dir.resolve(strict=True)
        except OSError:
            return None
        if resolved_parent != releases_dir:
            return None
        name = resolved.name
        if not name or name.startswith("."):
            return None
        return name

    def _atomic_symlink(self, link: Path, release: str) -> None:
        target = Path("releases") / release
        temp = link.parent / f".{link.name}.next-{os.getpid()}-{time.time_ns()}"
        try:
            if temp.exists() or temp.is_symlink():
                temp.unlink()
            os.symlink(str(target), str(temp), target_is_directory=True)
            os.replace(str(temp), str(link))
        except OSError as exc:
            raise DeployError(f"could not switch {link.name} symlink: {exc}") from exc
        finally:
            try:
                if temp.exists() or temp.is_symlink():
                    temp.unlink()
            except OSError:
                pass

    def _metadata_path(self, release: str) -> Path:
        return self.config.metadata_dir / f"{release}.json"

    def _read_metadata(self, release: str) -> dict[str, object]:
        path = self._metadata_path(release)
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return data if isinstance(data, dict) else {}

    def _write_metadata(self, release: str, payload: dict[str, object]) -> None:
        path = self._metadata_path(release)
        temp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
        try:
            with open(temp, "w", encoding="utf-8") as handle:
                json.dump(payload, handle, ensure_ascii=False, sort_keys=True)
                handle.write("\n")
                handle.flush()
                os.fsync(handle.fileno())
            os.chmod(temp, 0o600)
            if is_root():
                os.chown(temp, 0, 0)
            os.replace(temp, path)
        finally:
            if temp.exists():
                temp.unlink()

    def _validate_release_dir(self, release_dir: Path) -> None:
        if not release_dir.is_dir():
            raise DeployError("release directory is missing")
        for name in REQUIRED_FILES:
            if not (release_dir / name).is_file():
                raise DeployError(f"release is missing required file: {name}")
        if not any(
            entry.is_file() and SITEMAP_RE.match(entry.name)
            for entry in release_dir.iterdir()
        ):
            raise DeployError("release is missing a sitemap XML file")

    def _find_existing_release(self, commit: str, digest: str) -> Optional[str]:
        if not self.config.metadata_dir.is_dir():
            return None
        for path in sorted(self.config.metadata_dir.glob("*.json")):
            release = path.stem
            data = self._read_metadata(release)
            if data.get("commit") != commit or data.get("digest") != digest:
                continue
            release_dir = self.config.releases_dir / release
            try:
                self._validate_release_dir(release_dir)
            except DeployError:
                continue
            return release
        return None

    def _spool_archive(self, stream: BinaryIO) -> tuple[Path, str, int]:
        self.config.temp_dir.mkdir(parents=True, mode=0o700, exist_ok=True)
        fd, raw_path = tempfile.mkstemp(
            prefix="archive-",
            suffix=".tar.gz",
            dir=str(self.config.temp_dir),
        )
        path = Path(raw_path)
        digest = hashlib.sha256()
        total = 0
        try:
            with os.fdopen(fd, "wb") as handle:
                while True:
                    chunk = stream.read(1024 * 1024)
                    if not chunk:
                        break
                    total += len(chunk)
                    if total > self.config.max_archive_bytes:
                        raise DeployError(
                            f"archive exceeds {self.config.max_archive_bytes} bytes"
                        )
                    digest.update(chunk)
                    handle.write(chunk)
                handle.flush()
                os.fsync(handle.fileno())
            return path, digest.hexdigest(), total
        except Exception:
            try:
                path.unlink()
            except OSError:
                pass
            raise

    @staticmethod
    def _member_parts(name: str) -> tuple[str, ...]:
        if not name or "\x00" in name or "\\" in name or name.startswith("/"):
            raise DeployError(f"unsafe archive path: {name!r}")
        parts: list[str] = []
        for part in name.split("/"):
            if part in ("", "."):
                continue
            if part == "..":
                raise DeployError(f"path traversal in archive: {name!r}")
            parts.append(part)
        return tuple(parts)

    def _extract_archive(self, archive: Path, staging: Path) -> None:
        with tarfile.open(archive, mode="r:gz") as bundle:
            members = bundle.getmembers()
            if len(members) > self.config.max_files:
                raise DeployError(
                    f"archive contains more than {self.config.max_files} entries"
                )

            validated: list[tuple[tarfile.TarInfo, tuple[str, ...]]] = []
            file_paths: set[tuple[str, ...]] = set()
            dir_paths: set[tuple[str, ...]] = set()
            total_size = 0

            for member in members:
                parts = self._member_parts(member.name)
                is_dir = member.isdir()
                is_file = member.isreg() and not getattr(member, "issparse", lambda: False)()
                if not is_dir and not is_file:
                    raise DeployError(f"archive contains a forbidden entry: {member.name!r}")
                if is_file and not parts:
                    raise DeployError("archive contains an empty file path")
                if is_file:
                    if member.size < 0:
                        raise DeployError(f"archive contains an invalid size: {member.name!r}")
                    total_size += member.size
                    if total_size > self.config.max_extracted_bytes:
                        raise DeployError(
                            f"expanded archive exceeds {self.config.max_extracted_bytes} bytes"
                        )
                    if parts in file_paths or parts in dir_paths:
                        raise DeployError(f"archive contains a duplicate path: {member.name!r}")
                    file_paths.add(parts)
                elif parts:
                    if parts in file_paths:
                        raise DeployError(f"archive path changes type: {member.name!r}")
                    dir_paths.add(parts)
                validated.append((member, parts))

            if file_paths & dir_paths:
                raise DeployError("archive contains a path used as both file and directory")
            for parts in file_paths:
                for index in range(1, len(parts)):
                    if parts[:index] in file_paths:
                        raise DeployError("archive contains a file used as a parent directory")

            os.chmod(staging, 0o700)
            for member, parts in validated:
                if not parts:
                    continue
                target = staging.joinpath(*parts)
                if member.isdir():
                    target.mkdir(mode=0o755, parents=True, exist_ok=True)
                    continue
                target.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
                source = bundle.extractfile(member)
                if source is None:
                    raise DeployError(f"could not read archive member: {member.name!r}")
                flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | O_NOFOLLOW
                fd = os.open(str(target), flags, 0o644)
                written = 0
                try:
                    with os.fdopen(fd, "wb") as output:
                        while True:
                            chunk = source.read(1024 * 1024)
                            if not chunk:
                                break
                            written += len(chunk)
                            if written > member.size:
                                raise DeployError(
                                    f"archive member grew while reading: {member.name!r}"
                                )
                            output.write(chunk)
                        output.flush()
                except Exception:
                    try:
                        target.unlink()
                    except OSError:
                        pass
                    raise
                finally:
                    source.close()
                if written != member.size:
                    try:
                        target.unlink()
                    except OSError:
                        pass
                    raise DeployError(f"archive member was truncated: {member.name!r}")
                os.chmod(target, 0o644)

        self._validate_release_dir(staging)

    def _normalize_tree(self, root: Path) -> None:
        for current, directories, files in os.walk(root, topdown=True):
            current_path = Path(current)
            os.chmod(current_path, 0o755)
            if is_root():
                os.chown(current_path, 0, 0)
            for name in directories:
                path = current_path / name
                if path.is_symlink():
                    raise DeployError("release tree unexpectedly contains a symlink")
                os.chmod(path, 0o755)
                if is_root():
                    os.chown(path, 0, 0)
            for name in files:
                path = current_path / name
                if path.is_symlink() or not path.is_file():
                    raise DeployError("release tree contains a non-regular file")
                os.chmod(path, 0o644)
                if is_root():
                    os.chown(path, 0, 0)

    def _prepare_release(self, archive: Path, commit: str, digest: str) -> str:
        existing = self._find_existing_release(commit, digest)
        if existing:
            return existing

        timestamp = self._now().strftime("%Y%m%dT%H%M%SZ")
        base_name = f"{timestamp}-{commit[:12]}-{digest[:12]}"
        release = base_name
        suffix = 1
        while (self.config.releases_dir / release).exists():
            release = f"{base_name}-{suffix}"
            suffix += 1

        staging = self.config.releases_dir / f".staging-{os.getpid()}-{time.time_ns()}"
        try:
            staging.mkdir(mode=0o700, parents=False, exist_ok=False)
            try:
                self._extract_archive(archive, staging)
            except DeployError:
                raise
            except (tarfile.TarError, EOFError, OSError) as exc:
                raise DeployError(f"invalid or unreadable archive: {exc}") from exc
            self._normalize_tree(staging)
            release_dir = self.config.releases_dir / release
            os.replace(str(staging), str(release_dir))
            metadata = {
                "release": release,
                "commit": commit,
                "digest": digest,
                "created_at": self._now().isoformat(),
            }
            self._write_metadata(release, metadata)
            return release
        finally:
            if staging.exists():
                shutil.rmtree(staging, ignore_errors=True)

    def _nginx_test(self) -> None:
        try:
            result = self._runner(
                [self.config.nginx_bin, "-t"],
                capture_output=True,
                text=True,
                timeout=15,
                check=False,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise DeployError(f"nginx -t could not run: {exc}") from exc
        if result.returncode != 0:
            detail = _short_error(result.stderr or result.stdout)
            raise DeployError(f"nginx -t failed: {detail or f'exit {result.returncode}'}")

    def _check_health_once(self) -> tuple[bool, str]:
        if self._health_check is not None:
            return self._health_check()
        return local_health_check(self.config, run=self._runner)

    def _wait_healthy(self) -> None:
        last = "health check did not run"
        attempts = max(1, self.config.health_retries)
        for index in range(attempts):
            healthy, last = self._check_health_once()
            if healthy:
                return
            if index + 1 < attempts:
                self._sleep(self.config.health_delay)
        raise DeployError(last)

    def _activate(self, release: str) -> Optional[str]:
        old = self._read_link_release(self.config.current_link)
        if old:
            self._atomic_symlink(self.config.previous_link, old)
        self._atomic_symlink(self.config.current_link, release)
        return old

    def _restore_after_failed_health(self, old: Optional[str], failed: str) -> None:
        if old:
            self._atomic_symlink(self.config.current_link, old)
            self._atomic_symlink(self.config.previous_link, old)
            try:
                self._wait_healthy()
            except DeployError:
                pass
        self._audit(
            "install",
            "rolled_back",
            release=failed,
            restored=old or "",
        )

    def _prune_releases(self) -> list[str]:
        current = self._read_link_release(self.config.current_link)
        previous = self._read_link_release(self.config.previous_link)
        protected = {name for name in (current, previous) if name}
        releases = sorted(
            [
                entry.name
                for entry in self.config.releases_dir.iterdir()
                if entry.is_dir() and not entry.name.startswith(".")
            ],
            reverse=True,
        )
        selected = set(protected)
        for release in releases:
            if len(selected) >= self.config.keep_releases:
                break
            selected.add(release)
        removed: list[str] = []
        for release in releases:
            if release in selected:
                continue
            shutil.rmtree(self.config.releases_dir / release, ignore_errors=False)
            try:
                self._metadata_path(release).unlink()
            except FileNotFoundError:
                pass
            removed.append(release)
        return removed

    def install(self, stream: BinaryIO, commit: str, digest: str) -> int:
        if self.enforce_root and not is_root():
            raise DeployError("install must run as root")
        if not COMMIT_RE.fullmatch(commit):
            raise DeployError("commit must be a 40-character lowercase hex SHA")
        if not DIGEST_RE.fullmatch(digest):
            raise DeployError("digest must be a 64-character lowercase hex SHA-256")

        self._ensure_layout()
        archive: Optional[Path] = None
        with self._deploy_lock():
            try:
                try:
                    archive, actual_digest, archive_size = self._spool_archive(stream)
                except OSError as exc:
                    raise DeployError(f"could not receive archive: {exc}") from exc
                if not hmac.compare_digest(actual_digest, digest):
                    raise DeployError("archive SHA-256 does not match the requested digest")
                release = self._prepare_release(archive, commit, digest)
                release_dir = self.config.releases_dir / release
                self._validate_release_dir(release_dir)

                current = self._read_link_release(self.config.current_link)
                if current == release:
                    self._nginx_test()
                    self._wait_healthy()
                    self._audit(
                        "install",
                        "unchanged",
                        commit=commit,
                        digest=digest,
                        release=release,
                        archive_bytes=archive_size,
                    )
                    print(f"release {release} is already active")
                    return 0

                self._nginx_test()
                old = self._activate(release)
                try:
                    self._nginx_test()
                    self._wait_healthy()
                except DeployError as exc:
                    self._restore_after_failed_health(old, release)
                    self._audit(
                        "install",
                        "failed",
                        commit=commit,
                        digest=digest,
                        release=release,
                        error=str(exc),
                    )
                    raise DeployError(
                        f"new release failed health checks and was rolled back: {exc}"
                    ) from exc

                removed = self._prune_releases()
                self._audit(
                    "install",
                    "success",
                    commit=commit,
                    digest=digest,
                    release=release,
                    previous=old or "",
                    archive_bytes=archive_size,
                    pruned=removed,
                )
                print(f"activated release {release}")
                return 0
            finally:
                if archive is not None:
                    try:
                        archive.unlink()
                    except OSError:
                        pass

    def rollback(self) -> int:
        if self.enforce_root and not is_root():
            raise DeployError("rollback must run as root")
        self._ensure_layout()
        with self._deploy_lock():
            current = self._read_link_release(self.config.current_link)
            previous = self._read_link_release(self.config.previous_link)
            if not current:
                raise DeployError("there is no current release")
            if not previous:
                raise DeployError("there is no previous release to restore")
            if previous == current:
                raise DeployError("current and previous point to the same release")
            self._validate_release_dir(self.config.releases_dir / previous)
            self._nginx_test()
            self._atomic_symlink(self.config.current_link, previous)
            self._atomic_symlink(self.config.previous_link, current)
            try:
                self._nginx_test()
                self._wait_healthy()
            except DeployError as exc:
                self._atomic_symlink(self.config.current_link, current)
                self._atomic_symlink(self.config.previous_link, previous)
                self._audit(
                    "rollback",
                    "failed",
                    target=previous,
                    restored=current,
                    error=str(exc),
                )
                raise DeployError(f"rollback health check failed: {exc}") from exc
            removed = self._prune_releases()
            self._audit(
                "rollback",
                "success",
                current=previous,
                previous=current,
                pruned=removed,
            )
            print(f"rolled back to release {previous}")
            return 0

    def status(self) -> int:
        current = self._read_link_release(self.config.current_link)
        previous = self._read_link_release(self.config.previous_link)
        for label, release in (("current", current), ("previous", previous)):
            if release:
                data = self._read_metadata(release)
                commit = data.get("commit", "unknown")
                digest = data.get("digest", "unknown")
                print(f"{label}: {release} commit={commit} digest={digest}")
            else:
                print(f"{label}: none")
        count = 0
        if self.config.releases_dir.is_dir():
            count = sum(
                1
                for entry in self.config.releases_dir.iterdir()
                if entry.is_dir() and not entry.name.startswith(".")
            )
        print(f"releases: {count}")
        return 0


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="mizuki-release",
        description="Manage atomic Mizuki static releases on oci2.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)
    install = subparsers.add_parser("install", help="install a tar.gz from stdin")
    install.add_argument("commit")
    install.add_argument("digest")
    subparsers.add_parser("rollback", help="switch back to the previous release")
    subparsers.add_parser("status", help="show current and previous releases")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = _build_parser().parse_args(argv)
    manager = ReleaseManager(default_config())
    try:
        if args.command == "install":
            return manager.install(sys.stdin.buffer, args.commit, args.digest)
        if args.command == "rollback":
            return manager.rollback()
        if args.command == "status":
            return manager.status()
        raise DeployError(f"unsupported command: {args.command}")
    except DeployError as exc:
        print(f"mizuki-release: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())