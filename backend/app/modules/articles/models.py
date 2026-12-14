"""MongoDB document for this content type."""

from datetime import datetime

from beanie import PydanticObjectId
from pydantic import Field, field_validator

from app.core.models import ContentDocument
from app.core.rich_text import sanitize_rich_map


class Article(ContentDocument):
    """One article content record."""

    slug: str
    title: dict[str, str] = Field(default_factory=dict)
    body: dict[str, str] = Field(default_factory=dict)
    image_media_id: PydanticObjectId | None = None
    published_at: datetime | None = None

    @field_validator("body")
    @classmethod
    def _clean_body(cls, value: dict[str, str]) -> dict[str, str]:
        return sanitize_rich_map(value)

    class Settings:
        name = "articles"
