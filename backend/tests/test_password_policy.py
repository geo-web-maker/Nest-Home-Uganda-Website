import pytest

pytest.importorskip("pydantic")

from pydantic import ValidationError  # noqa: E402

from app.core.password_policy import password_problem  # noqa: E402
from app.modules.users.schemas import SetPasswordIn  # noqa: E402


def test_passwords_need_twelve_characters_and_no_forced_symbol_or_case_rule():
    assert password_problem("sunny-days-ahead") is None
    assert password_problem("tulip2026") == "Use at least 12 characters."
    with pytest.raises(ValidationError):
        SetPasswordIn(token="t" * 24, password="tulip2026")
    valid = "tulip-green-2026"
    assert SetPasswordIn(token="t" * 24, password=valid).password == valid


@pytest.mark.parametrize("bad", ["password", "Password123", "aaaaaaaa", "12345678"])
def test_common_or_repetitive_passwords_are_refused(bad):
    with pytest.raises(ValidationError):
        SetPasswordIn(token="t" * 24, password=bad)
