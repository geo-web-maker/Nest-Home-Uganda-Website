from datetime import datetime

from beanie import Document


class GuideCheck(Document):
    """One section on one device. The id is "target|app|key", so a section is stored once."""

    id: str
    target: str
    app: str
    key: str
    version: int
    ran_at: datetime
    ran_by: str
    skipped: int = 0
    missing: int = 0
    passed_at: datetime | None = None
    passed_by: str | None = None

    class Settings:
        name = "guide_checks"


class GuideClosure(Document):
    """A section closed to ordinary users. The id is "app|key". No record means open."""

    id: str
    closed_at: datetime
    closed_by: str

    class Settings:
        name = "guide_closures"


class GuideProgress(Document):
    """A section one person has finished. The id is "user|app|key"."""

    id: str
    user_id: str
    app: str
    key: str
    version: int
    done_at: datetime

    class Settings:
        name = "guide_progress"
        indexes = ["user_id"]
