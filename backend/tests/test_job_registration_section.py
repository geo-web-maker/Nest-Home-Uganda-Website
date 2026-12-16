"""Which departments show the professional registration section (no database needed)."""

import pytest

from app.core.errors import ValidationFailed
from app.modules.jobs.registration import normalise, section_visible
from app.modules.jobs.schemas import JobIn


@pytest.mark.parametrize(
    ("department", "choice", "expected"),
    [
        ("clinical", None, True),
        ("care", None, True),
        ("admin", None, False),
        ("admin", True, False),
        ("other", True, True),
        ("other", False, False),
        ("other", None, False),
    ],
)
def test_section_visibility(department: str, choice: bool | None, expected: bool) -> None:
    assert section_visible(department, choice) is expected


def test_other_department_needs_a_name_and_an_explicit_answer() -> None:
    with pytest.raises(ValidationFailed):
        normalise("other", "  ", True, False)
    with pytest.raises(ValidationFailed):
        normalise("other", "Pharmacy", None, False)
    assert normalise("other", " Pharmacy ", True, True) == ("Pharmacy", True, True)


def test_excluded_section_never_requires_a_registration_number() -> None:
    assert normalise("other", "Driving", False, True) == ("Driving", False, False)
    assert normalise("admin", "left over", True, True) == ("", None, False)
    assert normalise("clinical", "", None, True) == ("", None, True)


def test_job_schema_accepts_other_with_label() -> None:
    job = JobIn(
        title={"en": "Pharmacist"},
        department="other",
        department_label="Pharmacy",
        registration_section=True,
        location="Kampala",
    )
    assert job.department_label == "Pharmacy"
    assert job.registration_section is True
