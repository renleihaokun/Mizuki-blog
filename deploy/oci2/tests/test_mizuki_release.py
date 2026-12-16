from __future__ import annotations

import hashlib
import io
import os
import subprocess
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import mizuki_release as release  # noqa: E402


def make_tar(files: dict[str, bytes] | None = None, extras: list[tarfile.TarInfo] | None = None) -> bytes:
    payload = files or {
        "index.html": b"<html>ok</html>",
        "404.html": b"<html>missing</html>",
        "sitemap-0.xml": b"<urlset/>",
        "assets/app.js": b"console.log('ok')",
    }
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz") as bundle:
        for name, data in payload.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            info.mode = 0o644
            bundle.addfile(info, io.BytesIO(data))
        for info in extras or []:
            if info.isfile() and info.size:
                bundle.addfile(info, io.BytesIO(b"x" * info.size))
            else:
                bundle.addfile(info)
    return buffer.getvalue()


def symlinks_supported() -> bool:
    if not hasattr(os, "symlink"):
        return False
    try:
        with tempfile.TemporaryDirectory() as directory:
            os.symlink("target", Path(directory) / "link")
        return True
    except OSError:
        return False


class FakeRunner:
    def __call__(self, args, **kwargs):
        return subprocess.CompletedProcess(args, 0, "", "")


class ReleaseManagerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.health = {"ok": True, "message": "healthy"}
        self.config = release.ReleaseConfig(
            site_root=self.root / "www",
            state_root=self.root / "state",
            lock_path=self.root / "deploy.lock",
            log_path=self.root / "deploy.log",
            nginx_conf=self.root / "nginx.conf",
            nginx_bin="/bin/true",
            curl_bin="/bin/true",
            keep_releases=5,
            health_retries=1,
            health_delay=0,
            lock_timeout=1,
        )
        self.manager = self.make_manager()

    def tearDown(self) -> None:
        self.temp.cleanup()

    def make_manager(self, **overrides) -> release.ReleaseManager:
        config = release.ReleaseConfig(**{**self.config.__dict__, **overrides})
        return release.ReleaseManager(
            config,
            health_check=lambda: (self.health["ok"], self.health["message"]),
            runner=FakeRunner(),
            sleep=lambda _: None,
            enforce_root=False,
        )

    def install(self, manager: release.ReleaseManager, payload: bytes, commit: str, digest: str | None = None) -> int:
        actual = hashlib.sha256(payload).hexdigest() if digest is None else digest
        return manager.install(io.BytesIO(payload), commit, actual)

    def test_digest_mismatch_keeps_site_unchanged(self) -> None:
        payload = make_tar()
        with self.assertRaisesRegex(release.DeployError, "does not match"):
            self.install(self.manager, payload, "a" * 40, "0" * 64)
        self.assertIsNone(self.manager._read_link_release(self.config.current_link))

    def test_rejects_path_traversal(self) -> None:
        payload = make_tar(extras=[tarfile.TarInfo("../escape.txt")])
        with self.assertRaisesRegex(release.DeployError, "path traversal"):
            self.install(self.manager, payload, "a" * 40)
        self.assertFalse((self.root / "escape.txt").exists())

    def test_rejects_symlink_member(self) -> None:
        link = tarfile.TarInfo("linked")
        link.type = tarfile.SYMTYPE
        link.linkname = "/etc/passwd"
        payload = make_tar(extras=[link])
        with self.assertRaisesRegex(release.DeployError, "forbidden entry"):
            self.install(self.manager, payload, "a" * 40)

    def test_rejects_missing_required_entry(self) -> None:
        payload = make_tar(
            {
                "index.html": b"ok",
                "sitemap-0.xml": b"<urlset/>",
            }
        )
        with self.assertRaisesRegex(release.DeployError, "missing required file: 404.html"):
            self.install(self.manager, payload, "a" * 40)

    @unittest.skipUnless(os.name != "nt" and symlinks_supported(), "requires POSIX symlinks")
    def test_install_is_idempotent_for_same_artifact(self) -> None:
        payload = make_tar()
        self.assertEqual(self.install(self.manager, payload, "a" * 40), 0)
        first = self.manager._read_link_release(self.config.current_link)
        self.assertEqual(self.install(self.manager, payload, "a" * 40), 0)
        second = self.manager._read_link_release(self.config.current_link)
        self.assertEqual(first, second)
        releases = [entry.name for entry in self.config.releases_dir.iterdir() if entry.is_dir()]
        self.assertEqual(len(releases), 1)

    @unittest.skipUnless(os.name != "nt" and symlinks_supported(), "requires POSIX symlinks")
    def test_health_failure_restores_previous_release(self) -> None:
        first_payload = make_tar({"index.html": b"one", "404.html": b"404", "sitemap-0.xml": b"<urlset/>"})
        second_payload = make_tar({"index.html": b"two", "404.html": b"404", "sitemap-0.xml": b"<urlset/>"})
        self.install(self.manager, first_payload, "a" * 40)
        first = self.manager._read_link_release(self.config.current_link)

        self.health.update(ok=False, message="probe failed")
        with self.assertRaisesRegex(release.DeployError, "rolled back"):
            self.install(self.manager, second_payload, "b" * 40)

        self.assertEqual(self.manager._read_link_release(self.config.current_link), first)
        self.assertEqual(self.manager._read_link_release(self.config.previous_link), first)

    @unittest.skipUnless(os.name != "nt" and symlinks_supported(), "requires POSIX symlinks")
    def test_manual_rollback_swaps_current_and_previous(self) -> None:
        first_payload = make_tar({"index.html": b"one", "404.html": b"404", "sitemap-0.xml": b"<urlset/>"})
        second_payload = make_tar({"index.html": b"two", "404.html": b"404", "sitemap-0.xml": b"<urlset/>"})
        self.install(self.manager, first_payload, "a" * 40)
        self.install(self.manager, second_payload, "b" * 40)
        current_before = self.manager._read_link_release(self.config.current_link)
        previous_before = self.manager._read_link_release(self.config.previous_link)

        self.assertEqual(self.manager.rollback(), 0)
        self.assertEqual(self.manager._read_link_release(self.config.current_link), previous_before)
        self.assertEqual(self.manager._read_link_release(self.config.previous_link), current_before)

    @unittest.skipUnless(os.name != "nt" and symlinks_supported(), "requires POSIX symlinks")
    def test_retention_keeps_current_and_previous(self) -> None:
        manager = self.make_manager(keep_releases=3)
        for index in range(6):
            payload = make_tar(
                {
                    "index.html": f"v{index}".encode(),
                    "404.html": b"404",
                    "sitemap-0.xml": b"<urlset/>",
                }
            )
            self.install(manager, payload, f"{index + 1:040x}")
        current = manager._read_link_release(self.config.current_link)
        previous = manager._read_link_release(self.config.previous_link)
        names = [entry.name for entry in self.config.releases_dir.iterdir() if entry.is_dir()]
        self.assertLessEqual(len(names), 3)
        self.assertIn(current, names)
        self.assertIn(previous, names)

    @unittest.skipIf(release.fcntl is None, "requires POSIX file locking")
    def test_concurrent_deploy_is_rejected(self) -> None:
        manager = self.make_manager(lock_timeout=0.05)
        manager._ensure_layout()
        fd = os.open(str(self.config.lock_path), os.O_CREAT | os.O_RDWR, 0o600)
        try:
            release.fcntl.flock(fd, release.fcntl.LOCK_EX | release.fcntl.LOCK_NB)
            with self.assertRaisesRegex(release.DeployError, "still running"):
                with manager._deploy_lock():
                    pass
        finally:
            release.fcntl.flock(fd, release.fcntl.LOCK_UN)
            os.close(fd)


if __name__ == "__main__":
    unittest.main()