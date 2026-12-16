from types import SimpleNamespace

from app.modules.applications import messages

DOC = SimpleNamespace(job_title_snapshot="Registered Nurse")


def test_interview_without_a_location_says_details_will_follow():
    text = messages.default_message(DOC, "interview")
    assert "will be communicated" in text


def test_interview_with_details_includes_them():
    text = messages.default_message(DOC, "interview", "Kyaliwajjala office", "Monday 10am")
    assert "Kyaliwajjala office" in text and "Monday 10am" in text
