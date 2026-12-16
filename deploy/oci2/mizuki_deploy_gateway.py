#!/usr/bin/python3
"""Forced-command SSH gateway for GitHub Actions deployments."""

from __future__ import annotations

import os
import re
import sys

COMMAND_RE = re.compile(r"^deploy ([0-9a-f]{40}) ([0-9a-f]{64})$")
SUDO = "/usr/bin/sudo"
RELEASE_HELPER = "/usr/local/sbin/mizuki-release"


def main() -> int:
    command = os.environ.get("SSH_ORIGINAL_COMMAND", "")
    match = COMMAND_RE.fullmatch(command)
    if not match:
        print("mizuki-deploy: only the deploy protocol is allowed", file=sys.stderr)
        return 126

    commit, digest = match.groups()
    try:
        os.execv(
            SUDO,
            [
                SUDO,
                "-n",
                RELEASE_HELPER,
                "install",
                commit,
                digest,
            ],
        )
    except OSError as exc:
        print(f"mizuki-deploy: failed to start release helper: {exc}", file=sys.stderr)
        return 127
    return 0


if __name__ == "__main__":
    raise SystemExit(main())