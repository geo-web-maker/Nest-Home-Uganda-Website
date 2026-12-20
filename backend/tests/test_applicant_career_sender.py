"""Applicant emails go out from the shared career mailbox."""

import inspect

import pytest

from app.modules.applications import messages
from app.modules.mail import providers


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (None, "no-reply"),
        ("", "no-reply"),
        ("career", "career"),
        ("Career@bhcug.com", "career"),
        ("career@evil.com", "no-reply"),
        ("bad local@bhcug.com", "no-reply"),
        ("../x", "no-reply"),
    ],
)
def test_sender_local_part(value, expected):
    assert providers._sender_local_part(value, "bhcug.com") == expected


def test_applicant_notify_asks_for_career_sender():
    src = inspect.getsource(messages.notify)
    assert "from_address=CAREER_MAILBOX" in src
    assert messages.CAREER_MAILBOX == "career"


def test_adapter_uses_requested_shared_mailbox():
    src = inspect.getsource(providers.SystemMailOutboxAdapter.send)
    assert "_sender_local_part(from_address" in src
    assert "no-reply@{domain}" not in src
