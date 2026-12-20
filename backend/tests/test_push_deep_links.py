"""Push taps must open the exact place the notification is about."""

from urllib.parse import parse_qs, urlparse

from app.modules.mail.notify import mail_deep_link


def test_mail_link_names_mailbox_and_message():
    link = mail_deep_link("box-1", "msg-9")
    parsed = urlparse(link)
    assert parsed.path == "/mail"
    assert parse_qs(parsed.query) == {"mailbox": ["box-1"], "message": ["msg-9"]}


def test_mail_link_falls_back_to_the_mail_screen():
    assert mail_deep_link() == "/mail"
    assert mail_deep_link("box-1") == "/mail?mailbox=box-1"


def test_mail_link_escapes_values():
    assert "&" not in mail_deep_link("a&b", "c d").split("?", 1)[1].replace("&message=", "")
