"""Seasonal (holiday) themes: presets, validation and "which one is active now".

Pure Python with no framework imports so it can be tested on its own. An occasion is a dict:

    id, name                 identifier (a-z0-9_-) and display name
    mode                     "off" | "on" | "scheduled"
    start, end               "YYYY-MM-DD", used when mode is "scheduled" (inclusive)
    repeat_yearly            True: ignore the year and match month/day (wraps over New Year)
    colours                  {forest, gold, leaf, mint} hex; a missing colour keeps the brand colour
    banner                   greeting text for the public banner ("" = no banner)
    decor                    "none" | "snow" | "lights" | "confetti" | "hearts" | "stars"

The admin owns the list (`theme.seasonal`). The public site only ever receives the single active
occasion (`theme.seasonal_active`), worked out on the server in Africa/Kampala time.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping, Sequence
from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

TIMEZONE = "Africa/Kampala"
MODES = ("off", "on", "scheduled")
DECORS = ("none", "snow", "lights", "confetti", "hearts", "stars")
COLOUR_KEYS = ("forest", "gold", "leaf", "mint")
MAX_OCCASIONS = 24
MAX_BANNER = 140

_ID = re.compile(r"^[a-z0-9][a-z0-9_-]{0,39}$")
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ALLOWED = {"id", "name", "mode", "start", "end", "repeat_yearly", "colours", "banner", "decor"}


def _preset(oid, name, start, end, colours, banner, decor, yearly=True):
    return {
        "id": oid, "name": name, "mode": "off", "start": start, "end": end,
        "repeat_yearly": yearly, "colours": colours, "banner": banner, "decor": decor,
    }


# Fixed-date holidays repeat every year. Eid and Easter move, so they are not repeated: the admin
# enters the dates each year (the year in the dates below is only a starting suggestion).
PRESETS: list[dict[str, Any]] = [
    _preset("christmas", "Christmas", "2026-12-15", "2027-01-01",
            {"forest": "#14391F", "gold": "#E8A317", "leaf": "#B3202A", "mint": "#F6E6E0"},
            "Merry Christmas from all of us at Bloomwell Home Care", "snow"),
    _preset("new-year", "New Year", "2027-01-01", "2027-01-05",
            {"forest": "#1B2144", "gold": "#E8A317", "leaf": "#3C5BD8", "mint": "#E3E7F8"},
            "Happy New Year! Wishing you good health in the year ahead", "confetti"),
    _preset("valentines", "Valentine's Day", "2027-02-12", "2027-02-15",
            {"forest": "#5A1730", "gold": "#F2A65A", "leaf": "#C2185B", "mint": "#FBE4EC"},
            "Happy Valentine's Day. Care is love in action", "hearts"),
    _preset("easter", "Easter", "2027-03-25", "2027-03-30",
            {"forest": "#2B3A55", "gold": "#F0B323", "leaf": "#2F7A59", "mint": "#EAF3E4"},
            "Happy Easter to you and your family", "stars", yearly=False),
    _preset("eid-fitr", "Eid al-Fitr", "2027-03-09", "2027-03-12",
            {"forest": "#0B3B33", "gold": "#E4B33C", "leaf": "#08675F", "mint": "#E6F2EC"},
            "Eid Mubarak from Bloomwell Home Care", "stars", yearly=False),
    _preset("eid-adha", "Eid al-Adha", "2027-05-16", "2027-05-19",
            {"forest": "#0B3B33", "gold": "#E4B33C", "leaf": "#08675F", "mint": "#E6F2EC"},
            "Eid Mubarak from Bloomwell Home Care", "stars", yearly=False),
    _preset("independence", "Independence Day", "2026-10-07", "2026-10-10",
            {"forest": "#1B1B1B", "gold": "#F5C400", "leaf": "#C8102E", "mint": "#F6EFD2"},
            "Happy Independence Day, Uganda", "confetti"),
]


def default_occasions() -> list[dict[str, Any]]:
    """Fresh copies of the presets, all switched off."""
    return [{**p, "colours": dict(p["colours"])} for p in PRESETS]


def _reason(index: int, text: str) -> str:
    return f"Seasonal theme {index + 1}: {text}"


def validate(
    occasions: Any,
    contrast: Callable[[str, str], float],
) -> tuple[str, str] | None:
    """Return (message, field) for the first problem, or None when the list is acceptable."""
    if not isinstance(occasions, list) or len(occasions) > MAX_OCCASIONS:
        return f"Use a list of at most {MAX_OCCASIONS} seasonal themes.", "seasonal"
    seen: set[str] = set()
    for i, item in enumerate(occasions):
        if not isinstance(item, dict) or not set(item) <= _ALLOWED:
            return _reason(i, "unexpected fields."), "seasonal"
        oid, name = item.get("id"), item.get("name")
        if not isinstance(oid, str) or not _ID.fullmatch(oid):
            return _reason(i, "the id may use a-z, 0-9, - and _ only."), "seasonal"
        if oid in seen:
            return _reason(i, f"the id '{oid}' is used twice."), "seasonal"
        seen.add(oid)
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 60:
            return _reason(i, "give it a name of up to 60 characters."), "seasonal"
        mode = item.get("mode", "off")
        if mode not in MODES:
            return _reason(i, "mode must be off, on or scheduled."), "seasonal"
        if item.get("decor", "none") not in DECORS:
            return _reason(i, "choose a supported decoration."), "seasonal"
        banner = item.get("banner", "")
        if not isinstance(banner, str) or len(banner) > MAX_BANNER:
            return _reason(i, f"the banner is limited to {MAX_BANNER} characters."), "seasonal"
        if not isinstance(item.get("repeat_yearly", False), bool):
            return _reason(i, "repeat_yearly must be true or false."), "seasonal"
        colours = item.get("colours", {})
        if not isinstance(colours, dict) or not set(colours) <= set(COLOUR_KEYS):
            return _reason(i, "colours may only be forest, gold, leaf and mint."), "seasonal"
        for key, value in colours.items():
            if not isinstance(value, str) or not _HEX.fullmatch(value):
                return _reason(i, f"{key} must be a six-digit hex colour."), "seasonal"
        if "forest" in colours and contrast("#F2F8F6", colours["forest"]) < 4.5:
            return _reason(i, "forest does not give light text enough contrast."), "seasonal"
        if "gold" in colours and contrast("#1B1706", colours["gold"]) < 4.5:
            return _reason(i, "gold does not give dark text enough contrast."), "seasonal"
        if "leaf" in colours and contrast("#F2F8F6", colours["leaf"]) < 4.5:
            return _reason(i, "leaf does not give light text enough contrast."), "seasonal"
        if "mint" in colours and contrast("#0B2E2A", colours["mint"]) < 4.5:
            return _reason(i, "mint does not give dark text enough contrast."), "seasonal"
        if mode == "scheduled":
            start, end = item.get("start"), item.get("end")
            if _parse(start) is None or _parse(end) is None:
                return _reason(i, "scheduled themes need valid start and end dates."), "seasonal"
            if not item.get("repeat_yearly", False) and _parse(end) < _parse(start):  # type: ignore[operator]
                return _reason(i, "the end date is before the start date."), "seasonal"
    return None


def _parse(value: Any) -> date | None:
    if not isinstance(value, str) or not _DATE.fullmatch(value):
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def _in_window(item: Mapping[str, Any], today: date) -> bool:
    start, end = _parse(item.get("start")), _parse(item.get("end"))
    if start is None or end is None:
        return False
    if not item.get("repeat_yearly", False):
        return start <= today <= end
    now, a, b = (today.month, today.day), (start.month, start.day), (end.month, end.day)
    return a <= now <= b if a <= b else (now >= a or now <= b)  # wraps over New Year


def active(occasions: Sequence[Mapping[str, Any]] | None, now: datetime | None = None) -> dict[str, Any] | None:
    """The occasion to show right now, or None. "on" beats "scheduled"; earlier in the list wins."""
    if not occasions:
        return None
    today = (now or datetime.now(ZoneInfo(TIMEZONE))).astimezone(ZoneInfo(TIMEZONE)).date()
    chosen = next((o for o in occasions if o.get("mode") == "on"), None)
    if chosen is None:
        chosen = next((o for o in occasions if o.get("mode") == "scheduled" and _in_window(o, today)), None)
    if chosen is None:
        return None
    colours = {k: v for k, v in (chosen.get("colours") or {}).items() if k in COLOUR_KEYS and _HEX.fullmatch(str(v))}
    return {
        "id": chosen["id"],
        "name": chosen["name"],
        "colours": colours,
        "banner": chosen.get("banner", ""),
        "decor": chosen.get("decor", "none"),
    }
