"""MongoDB documents for feedback forms and the answers people send."""

from datetime import datetime
from typing import Literal

from beanie import PydanticObjectId
from pydantic import BaseModel, Field

from app.core.models import TimestampedDocument

QuestionType = Literal[
    "rating",  # stars, 1 to 5
    "score",  # 0 to 10 (net promoter style)
    "yes_no",
    "single_choice",
    "multi_choice",
    "short_text",
    "long_text",
]
FormStatus = Literal["draft", "open", "closed"]
AnswerValue = str | int | list[str]


class Question(BaseModel):
    id: str = Field(min_length=1, max_length=24)  # stable: answers point at it
    type: QuestionType
    text: str = Field(min_length=1, max_length=300)
    required: bool = False
    options: list[str] = Field(default_factory=list)  # choice questions only


class FeedbackForm(TimestampedDocument):
    title: str
    slug: str
    description: str = ""
    thank_you: str = ""
    status: FormStatus = "draft"
    # True: answers are never linked to a person. False: the form is sent to named clients.
    anonymous: bool = True
    questions: list[Question] = Field(default_factory=list)

    class Settings:
        name = "feedback_forms"


class Answer(BaseModel):
    question_id: str
    value: AnswerValue


class FeedbackResponse(TimestampedDocument):
    form_id: PydanticObjectId
    answers: list[Answer] = Field(default_factory=list)
    language: str = "en"
    ip_hash: str | None = None
    # Set only when the form is not anonymous and the answer came from a client's personal link.
    client_id: str | None = None
    client_name: str | None = None

    class Settings:
        name = "feedback_responses"


class FeedbackInvite(TimestampedDocument):
    """A personal, single-use link for one client. Used for both anonymous and named forms."""

    form_id: PydanticObjectId
    client_id: str
    client_name: str  # snapshot, so the list stays readable if the client is renamed
    token: str
    created_by: str | None = None
    used_at: datetime | None = None

    class Settings:
        name = "feedback_invites"
