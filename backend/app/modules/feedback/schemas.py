import re
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, BeforeValidator, Field, field_validator, model_validator

from app.modules.feedback.models import AnswerValue, FormStatus, QuestionType

_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _clean(value: str) -> str:
    return _CONTROL.sub("", value).strip()


Clean = Annotated[str, BeforeValidator(lambda v: _clean(v) if isinstance(v, str) else v)]
CHOICE_TYPES = ("single_choice", "multi_choice")
MAX_QUESTIONS = 30


class QuestionIn(BaseModel):
    id: Clean | None = Field(default=None, max_length=24)
    type: QuestionType
    text: Clean = Field(min_length=1, max_length=300)
    required: bool = False
    options: list[Clean] = Field(default_factory=list, max_length=12)

    @model_validator(mode="after")
    def _options(self) -> "QuestionIn":
        self.options = [o for o in self.options if o]
        if self.type in CHOICE_TYPES:
            if len(self.options) < 2:
                raise ValueError("A choice question needs at least two options.")
            if len({o.lower() for o in self.options}) != len(self.options):
                raise ValueError("Options must be different from each other.")
            if any(len(o) > 120 for o in self.options):
                raise ValueError("An option can have at most 120 characters.")
        else:
            self.options = []
        return self


class QuestionOut(BaseModel):
    id: str
    type: QuestionType
    text: str
    required: bool
    options: list[str]


class FormIn(BaseModel):
    title: Clean = Field(min_length=2, max_length=120)
    description: Clean = Field(default="", max_length=600)
    thank_you: Clean = Field(default="", max_length=400)
    status: FormStatus = "draft"
    anonymous: bool = True
    questions: list[QuestionIn] = Field(default_factory=list, max_length=MAX_QUESTIONS)

    @field_validator("questions")
    @classmethod
    def _ids(cls, value: list[QuestionIn]) -> list[QuestionIn]:
        ids = [q.id for q in value if q.id]
        if len(set(ids)) != len(ids):
            raise ValueError("Question ids must be unique.")
        return value


class FormUpdate(BaseModel):
    title: Clean | None = Field(default=None, min_length=2, max_length=120)
    description: Clean | None = Field(default=None, max_length=600)
    thank_you: Clean | None = Field(default=None, max_length=400)
    status: FormStatus | None = None
    anonymous: bool | None = None
    questions: list[QuestionIn] | None = Field(default=None, max_length=MAX_QUESTIONS)

    @field_validator("questions")
    @classmethod
    def _ids(cls, value: list[QuestionIn] | None) -> list[QuestionIn] | None:
        if value is not None:
            ids = [q.id for q in value if q.id]
            if len(set(ids)) != len(ids):
                raise ValueError("Question ids must be unique.")
        return value


class FormListItem(BaseModel):
    id: str
    title: str
    slug: str
    status: FormStatus
    anonymous: bool
    question_count: int
    response_count: int
    created_at: datetime
    updated_at: datetime


class FormDetail(FormListItem):
    description: str
    thank_you: str
    questions: list[QuestionOut]
    public_url: str  # full shareable link; empty until the public site URL is configured


class FormPublic(BaseModel):
    slug: str
    anonymous: bool
    personal: bool  # opened from a client's own link
    title: str
    description: str
    thank_you: str
    questions: list[QuestionOut]


class AnswerIn(BaseModel):
    question_id: str = Field(max_length=24)
    value: AnswerValue | None = None


class ResponseCreate(BaseModel):
    answers: list[AnswerIn] = Field(max_length=MAX_QUESTIONS)
    token: str | None = Field(default=None, max_length=64)
    website: str = Field(default="", max_length=200)  # honeypot: real people leave it empty


class ResponseCreated(BaseModel):
    ok: bool = True
    thank_you: str = ""


class AnswerOut(BaseModel):
    question_id: str
    value: AnswerValue


class ResponseOut(BaseModel):
    id: str
    created_at: datetime
    client_id: str | None = None
    client_name: str | None = None
    answers: list[AnswerOut]


class QuestionSummary(BaseModel):
    question_id: str
    type: QuestionType
    text: str
    answered: int
    average: float | None = None  # rating, score, yes_no (share of yes, 0 to 1)
    counts: dict[str, int] = Field(default_factory=dict)  # per rating, option or yes/no
    recent_text: list[str] = Field(default_factory=list)  # newest first, text questions only


class FormSummary(BaseModel):
    form_id: str
    total: int
    last_response_at: datetime | None
    questions: list[QuestionSummary]
    # Promoters minus detractors, as a percentage, if the form has a score question.
    nps: int | None = None


class StandardQuestion(BaseModel):
    key: str
    type: QuestionType
    text: str
    options: list[str] = Field(default_factory=list)


class InviteCreate(BaseModel):
    client_id: str = Field(min_length=1, max_length=64)


class InviteOut(BaseModel):
    id: str
    client_id: str
    client_name: str
    token: str
    link: str  # full single-use link for this client; empty until the public site URL is configured
    created_at: datetime
    used_at: datetime | None
