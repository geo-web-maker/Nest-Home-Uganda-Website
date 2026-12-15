#!/usr/bin/env python3
"""Fail fast in GitHub Actions when a required encrypted-backup secret is absent."""

from __future__ import annotations

import os
import sys
from collections.abc import Mapping

REQUIRED = (
    "B2_ENDPOINT",
    "B2_KEY",
    "B2_SECRET",
    "BACKUP_BUCKET",
    "BACKUP_PASSPHRASE",
    "BACKUP_SOURCE_URI_PRIMARY",
)
OPTIONAL = ("BACKUP_SOURCE_URI_CARE",)


def missing_required(env: Mapping[str, str]) -> list[str]:
    return [name for name in REQUIRED if not str(env.get(name, "")).strip()]


def main() -> int:
    missing = missing_required(os.environ)
    if missing:
        print("Missing required GitHub Actions secrets: " + ", ".join(missing), file=sys.stderr)
        print("Add them under repository Settings > Secrets and variables > Actions.", file=sys.stderr)
        return 1
    absent_optional = [name for name in OPTIONAL if not os.environ.get(name, "").strip()]
    if absent_optional:
        print("Optional backup paths not configured: " + ", ".join(absent_optional))
    print("Required GitHub backup secrets are present (values were not printed).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
