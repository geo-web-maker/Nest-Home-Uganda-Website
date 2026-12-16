"""Education and experience entries on an application: shapes and pure rules. No I/O."""

import re
from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.modules.applications import rules

MAX_ENTRIES = 10
MAX_TOTAL_BYTES = 20 * 1024 * 1024  # all files on one application together

Level = Literal[
    "uce", "uace", "certificate", "diploma", "bachelor", "postgraduate", "short_course", "other"
]
LEVEL_LABELS: dict[str, str] = {
    "uce": "UCE (O-level)",
    "uace": "UACE (A-level)",
    "certificate": "Certificate",
    "diploma": "Diploma",
    "bachelor": "Bachelor's degree",
    "postgraduate": "Postgraduate",
    "short_course": "Short course",
    "other": "Other",
}
_NEEDS_COURSE = {"certificate", "diploma", "bachelor", "postgraduate", "short_course", "other"}
_MONTH = re.compile(r"^(19|20)\d{2}-(0[1-9]|1[0-2])$")


def _text(value: object) -> object:
    return rules.clean(value) if isinstance(value, str) else value


class EducationIn(BaseModel):
    level: Level
    institution: str = Field(min_length=2, max_length=150)
    year: int = Field(ge=1950, le=2100)
    course: str = Field(default="", max_length=120)
    result: str = Field(default="", max_length=120)
    subjects: str = Field(default="", max_length=300)
    file_index: int | None = Field(default=None, ge=0, lt=MAX_ENTRIES)

    _clean = field_validator("institution", "course", "result", "subjects", mode="before")(_text)

    @model_validator(mode="after")
    def _course(self) -> "EducationIn":
        if self.level in _NEEDS_COURSE and not self.course:
            raise ValueError("Enter the course name.")
        if self.year > date.today().year:
            raise ValueError("The year cannot be in the future.")
        return self


class ExperienceIn(BaseModel):
    employer: str = Field(min_length=2, max_length=150)
    role: str = Field(min_length=2, max_length=120)
    start: str
    end: str = ""
    current: bool = False
    description: str = Field(default="", max_length=300)

    _clean = field_validator("employer", "role", "description", mode="before")(_text)

    @model_validator(mode="after")
    def _dates(self) -> "ExperienceIn":
        if self.current:
            self.end = ""
        if not _MONTH.match(self.start) or (not self.current and not _MONTH.match(self.end)):
            raise ValueError("Enter the start and end month.")
        this_month = date.today().strftime("%Y-%m")
        if self.start > this_month or self.end > this_month:
            raise ValueError("Dates cannot be in the future.")
        if not self.current and self.end < self.start:
            raise ValueError("The end month is before the start month.")
        return self


def _months(value: str) -> int:
    year, month = value.split("-")
    return int(year) * 12 + int(month) - 1


def total_years(entries: list[ExperienceIn], today: date | None = None) -> int:
    """Whole years worked. Overlapping jobs are counted once; both end months count."""
    now = (today or date.today()).strftime("%Y-%m")
    spans = sorted((_months(e.start), _months(now if e.current else e.end) + 1) for e in entries)
    total, reached = 0, 0
    for start, end in spans:
        total += max(0, end - max(start, reached))
        reached = max(reached, end)
    return min(50, total // 12)


def qualification_summary(entries: list[EducationIn]) -> str:
    """One line for lists and reports: the highest level given."""
    order = ["other", "short_course", "uce", "uace", "certificate", "diploma", "bachelor", "postgraduate"]
    best = max(entries, key=lambda e: (order.index(e.level), e.year))
    label = LEVEL_LABELS[best.level]
    return f"{label}: {best.course}"[:120] if best.course else label
