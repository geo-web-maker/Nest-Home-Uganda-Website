from datetime import date, datetime
from typing import Annotated, Literal

from beanie import PydanticObjectId
from pydantic import BaseModel, BeforeValidator, EmailStr, Field, ValidationInfo, field_validator

from app.core.phone import normalise_e164
from app.modules.applications import history, rules
from app.modules.applications.models import ExperienceEntry, Stage

Clean = Annotated[str, BeforeValidator(lambda v: rules.clean(v) if isinstance(v, str) else v)]


class ApplicationCreate(BaseModel):
    """The text fields of the public form (spec 6.3). The CV file is checked separately."""

    job_id: str | None = None
    education: list[history.EducationIn] = Field(default_factory=list, max_length=history.MAX_ENTRIES)
    experience: list[history.ExperienceIn] = Field(default_factory=list, max_length=history.MAX_ENTRIES)
    registration_expiry: str = Field(default="", max_length=10)
    name: Clean = Field(min_length=2, max_length=100)
    phone: Clean = Field(max_length=30)
    email: EmailStr = Field(max_length=254)
    registration_number: Clean = Field(default="", max_length=100)
    # Required only from a form that sends no education list.
    qualification: Clean = Field(default="", max_length=120, validate_default=True)
    experience_years: int = Field(ge=0, le=50)
    area: Clean = Field(min_length=2, max_length=100)
    availability: Clean = Field(min_length=1, max_length=300)
    cover_note: Clean = Field(default="", max_length=1000)
    consent: bool
    website: str = Field(default="", max_length=200)  # honeypot: humans never see it

    @field_validator("qualification")
    @classmethod
    def _qualification(cls, value: str, info: ValidationInfo) -> str:
        if not value and not info.data.get("education"):
            raise ValueError("Add at least one qualification.")
        return value

    @field_validator("registration_expiry")
    @classmethod
    def _expiry(cls, value: str) -> str:
        if value:
            try:
                date.fromisoformat(value)
            except ValueError as exc:
                raise ValueError("Enter a valid expiry date.") from exc
        return value

    @field_validator("job_id", mode="before")
    @classmethod
    def _job(cls, value: object) -> object:
        if value in (None, ""):
            return None
        if not isinstance(value, str) or not PydanticObjectId.is_valid(value):
            raise ValueError("Choose a role from the list.")
        return value

    @field_validator("name")
    @classmethod
    def _no_links(cls, value: str) -> str:
        if rules.has_link(value):
            raise ValueError("Please enter your name only.")
        return value

    @field_validator("phone")
    @classmethod
    def _uganda_phone(cls, value: str) -> str:
        if normalise_e164(value) is None:
            raise ValueError("Enter a valid Uganda phone number, for example 0787 499 988.")
        return value

    @field_validator("consent")
    @classmethod
    def _consent(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("Please tick the box so we can contact you.")
        return value


class ApplicationReceived(BaseModel):
    status: Literal["received"] = "received"


class ApplicationItem(BaseModel):
    id: str
    name: str
    job_id: str | None
    job_title: str
    experience_years: int
    stage: Stage
    rating: int | None
    applied_at: datetime


class ApplicationEventOut(BaseModel):
    at: datetime
    text: str
    user_name: str | None


class EducationOut(BaseModel):
    id: str
    level: str
    level_label: str
    institution: str
    year: int
    course: str
    result: str
    subjects: str
    file_name: str
    file_available: bool


class ApplicationDetail(ApplicationItem):
    phone_e164: str
    email: str
    registration_number: str
    qualification: str
    area: str
    availability: str
    cover_note: str
    cv_file_name: str
    cv_available: bool
    education: list[EducationOut]
    experience: list[ExperienceEntry]
    registration_expiry: str
    registration_file_name: str
    registration_file_available: bool
    decline_reason: str | None
    answers: dict[str, str]
    events: list[ApplicationEventOut]


class ApplicationUpdate(BaseModel):
    """Only fields that are present change. `rating: null` clears the rating."""

    stage: Stage | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    decline_reason: Clean | None = Field(default=None, max_length=300)
    notify: bool = True  # email and SMS the applicant when the stage changes
    message: str = Field(default="", max_length=4000)  # edited wording; empty uses the default
    interview_location: Clean = Field(default="", max_length=200)
    interview_when: Clean = Field(default="", max_length=100)
    create_account: bool = True  # only used when the stage becomes "hired"


class MessagePreview(BaseModel):
    subject: str
    message: str
    sms: str
    sender: str = ""


class NoteIn(BaseModel):
    text: Clean = Field(min_length=1, max_length=1000)


class CvLink(BaseModel):
    url: str
    expires_at: datetime
