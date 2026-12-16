"""Education and experience rules. No database."""

from datetime import date

import pytest
from pydantic import ValidationError

from app.modules.applications import history, rules
from app.modules.applications.schemas import ApplicationCreate

UCE = {"level": "uce", "institution": "Kololo SS", "year": 2015}
JOB = {"employer": "Mulago", "role": "Nurse", "start": "2020-01", "end": "2021-12"}


def test_overlapping_jobs_are_counted_once() -> None:
    jobs = [history.ExperienceIn(**JOB), history.ExperienceIn(**{**JOB, "start": "2021-01"})]
    assert history.total_years(jobs, date(2026, 1, 1)) == 2


def test_a_diploma_needs_a_course_name() -> None:
    with pytest.raises(ValidationError):
        history.EducationIn(**{**UCE, "level": "diploma"})


def test_an_end_before_the_start_is_refused() -> None:
    with pytest.raises(ValidationError):
        history.ExperienceIn(**{**JOB, "end": "2019-01"})


def test_education_replaces_the_old_qualification_field() -> None:
    base = {
        "name": "Mary Atim", "phone": "0787 499 988", "email": "mary.atim@gmail.com",
        "experience_years": 0, "area": "Ntinda", "availability": "Immediately", "consent": True,
    }
    assert ApplicationCreate(**base, education=[UCE]).qualification == ""
    with pytest.raises(ValidationError):
        ApplicationCreate(**base)


def test_photos_are_accepted_as_documents_but_not_as_a_cv() -> None:
    jpg = b"\xff\xd8\xff\xe0rest"
    assert rules.detect_document_type(jpg, "slip.jpg") == ("image/jpeg", "jpg")
    assert rules.detect_cv_type(jpg, "slip.jpg") is None
