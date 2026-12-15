from __future__ import annotations

import importlib.util
from pathlib import Path


SCRIPT = Path(__file__).parents[2] / "scripts" / "validate-github-backup-env.py"
SPEC = importlib.util.spec_from_file_location("validate_github_backup_env", SCRIPT)
assert SPEC and SPEC.loader
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def test_validator_lists_missing_required_names_without_values():
    missing = MODULE.missing_required({"B2_ENDPOINT": "https://example.invalid", "B2_KEY": "secret"})
    assert missing == [
        "B2_SECRET", "BACKUP_BUCKET", "BACKUP_PASSPHRASE", "BACKUP_SOURCE_URI_PRIMARY"
    ]
    assert "secret" not in " ".join(missing)


def test_validator_accepts_a_complete_environment():
    environment = {name: "value" for name in MODULE.REQUIRED}
    assert MODULE.missing_required(environment) == []


def test_validator_does_not_require_optional_care_database_secret():
    environment = {name: "value" for name in MODULE.REQUIRED}
    environment.pop("BACKUP_SOURCE_URI_CARE", None)
    assert MODULE.missing_required(environment) == []
