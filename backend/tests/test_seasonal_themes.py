"""Seasonal holiday themes: validation, scheduling in Kampala time and the public payload."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from app.core.config import Settings
from app.modules.settings import seasonal
from app.modules.settings.defaults import setting_defaults
from app.modules.settings.service import contrast_ratio

KLA = ZoneInfo("Africa/Kampala")


def at(y: int, m: int, d: int, h: int = 12) -> datetime:
    return datetime(y, m, d, h, tzinfo=KLA)


def occ(**over):
    base = {
        "id": "x", "name": "X", "mode": "off", "start": "2026-12-15", "end": "2027-01-01",
        "repeat_yearly": False, "colours": {}, "banner": "", "decor": "none",
    }
    return {**base, **over}


def test_defaults_ship_every_preset_switched_off_and_valid() -> None:
    values = setting_defaults(Settings(business_email="info@example.test"))
    items = values["theme.seasonal"]
    assert {o["id"] for o in items} >= {"christmas", "new-year", "easter", "eid-fitr", "eid-adha"}
    assert all(o["mode"] == "off" for o in items)
    assert seasonal.validate(items, contrast_ratio) is None
    assert seasonal.active(items, at(2026, 12, 25)) is None


def test_default_occasions_returns_independent_copies() -> None:
    first = seasonal.default_occasions()
    first[0]["colours"]["forest"] = "#000000"
    assert seasonal.default_occasions()[0]["colours"]["forest"] != "#000000"


def test_mode_on_is_active_regardless_of_dates() -> None:
    result = seasonal.active([occ(mode="on", banner="Hi", decor="snow")], at(2026, 6, 1))
    assert result and result["id"] == "x" and result["banner"] == "Hi" and result["decor"] == "snow"


def test_scheduled_window_is_inclusive_in_kampala_time() -> None:
    items = [occ(mode="scheduled")]
    assert seasonal.active(items, at(2026, 12, 14)) is None
    assert seasonal.active(items, at(2026, 12, 15, 0)) is not None
    assert seasonal.active(items, at(2027, 1, 1, 23)) is not None
    assert seasonal.active(items, at(2027, 1, 2)) is None


def test_kampala_midnight_uses_local_date_not_utc() -> None:
    # 01:00 on 15 Dec in Kampala is still 14 Dec in UTC.
    utc = datetime(2026, 12, 14, 22, 0, tzinfo=ZoneInfo("UTC"))
    assert seasonal.active([occ(mode="scheduled")], utc) is not None


def test_yearly_repeat_wraps_over_new_year_and_ignores_year() -> None:
    items = [occ(mode="scheduled", repeat_yearly=True, start="2026-12-15", end="2027-01-02")]
    assert seasonal.active(items, at(2031, 12, 20)) is not None
    assert seasonal.active(items, at(2032, 1, 2)) is not None
    assert seasonal.active(items, at(2032, 1, 3)) is None
    assert seasonal.active(items, at(2032, 7, 1)) is None


def test_non_repeating_theme_does_not_return_next_year() -> None:
    assert seasonal.active([occ(mode="scheduled")], at(2027, 12, 20)) is None


def test_on_beats_scheduled_and_earlier_wins_within_a_mode() -> None:
    items = [
        occ(id="a", mode="scheduled"),
        occ(id="b", mode="scheduled"),
        occ(id="c", mode="on"),
    ]
    assert seasonal.active(items, at(2026, 12, 20))["id"] == "c"
    assert seasonal.active(items[:2], at(2026, 12, 20))["id"] == "a"


def test_off_never_shows() -> None:
    assert seasonal.active([occ(mode="off")], at(2026, 12, 20)) is None
    assert seasonal.active(None) is None
    assert seasonal.active([]) is None


def test_public_payload_has_only_the_needed_fields() -> None:
    items = [occ(mode="on", colours={"forest": "#14391F"}, banner="Hi", decor="lights")]
    assert set(seasonal.active(items, at(2026, 12, 20))) == {"id", "name", "colours", "banner", "decor"}


def test_active_drops_unknown_or_malformed_colours() -> None:
    items = [occ(mode="on", colours={"forest": "#14391F", "gold": "red", "evil": "#000000"})]
    assert seasonal.active(items, at(2026, 12, 20))["colours"] == {"forest": "#14391F"}


@pytest.mark.parametrize(
    "bad",
    [
        {"id": "Bad Id"},
        {"name": ""},
        {"mode": "sometimes"},
        {"decor": "fireworks"},
        {"banner": "x" * 141},
        {"repeat_yearly": "yes"},
        {"colours": {"forest": "green"}},
        {"colours": {"sky": "#112233"}},
        {"colours": {"forest": "#EEEEEE"}},  # light text unreadable on it
        {"colours": {"gold": "#222222"}},  # dark text unreadable on it
        {"colours": {"leaf": "#9ADBA8"}},  # light text unreadable on it
        {"colours": {"mint": "#335577"}},  # dark text unreadable on it
        {"mode": "scheduled", "start": "15/12/2026"},
        {"mode": "scheduled", "end": "2026-02-30"},
        {"mode": "scheduled", "start": "2027-01-02", "end": "2026-12-15"},
    ],
)
def test_validate_rejects_bad_entries(bad) -> None:
    assert seasonal.validate([occ(**bad)], contrast_ratio) is not None


def test_validate_rejects_extra_fields_duplicates_and_non_lists() -> None:
    assert seasonal.validate([{**occ(), "script": "<b>"}], contrast_ratio)
    assert seasonal.validate([occ(), occ()], contrast_ratio)
    assert seasonal.validate({"id": "x"}, contrast_ratio)
    assert seasonal.validate([occ(id=f"o{i}") for i in range(25)], contrast_ratio)


def test_validate_accepts_a_yearly_window_that_wraps_new_year() -> None:
    wraps = occ(mode="scheduled", repeat_yearly=True, start="2026-12-15", end="2026-01-02")
    assert seasonal.validate([wraps], contrast_ratio) is None
