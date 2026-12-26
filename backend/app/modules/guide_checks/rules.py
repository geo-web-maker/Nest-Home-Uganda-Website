"""Pure rules for practice-tour sign-off. No database."""

from collections.abc import Iterable
from typing import Protocol

from app.modules.guide_checks import catalogue


class Row(Protocol):
    target: str
    app: str
    key: str
    version: int
    passed_at: object


def current_version(target: str, app: str, key: str) -> int | None:
    """The version a run must have, or None when this device does not have that section."""
    if app not in catalogue.TARGET_APPS.get(target, ()):
        return None
    return catalogue.sections(app).get(key)


def known_section(app: str, key: str) -> bool:
    return key in catalogue.sections(app)


def released(rows: Iterable[Row]) -> bool:
    """True only when every required section is ticked at its current version."""
    passed = {(r.target, r.app, r.key, r.version) for r in rows if r.passed_at}
    return all(item in passed for item in catalogue.required())
