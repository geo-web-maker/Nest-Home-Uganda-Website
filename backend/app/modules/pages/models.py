"""MongoDB document for this content type."""

from pydantic import Field, field_validator

from app.core.models import ContentDocument
from app.core.rich_text import sanitize_rich_map


class ContentPage(ContentDocument):
    """One page content record."""

    key: str
    title: dict[str, str] = Field(default_factory=dict)
    body: dict[str, str] = Field(default_factory=dict)
    published: bool = False

    @field_validator("body")
    @classmethod
    def _clean_body(cls, value: dict[str, str]) -> dict[str, str]:
        return sanitize_rich_map(value)

    class Settings:
        name = "pages"
