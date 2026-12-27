from datetime import datetime

from beanie import PydanticObjectId
from pydantic import Field

from app.core.models import TimestampedDocument


class User(TimestampedDocument):
    name: str
    email: str  # unique, lowercase
    password_hash: str
    scopes: list[str] = Field(default_factory=list)
    is_superadmin: bool = False
    is_active: bool = True
    totp_secret: str | None = None  # encrypted; TOTP flow comes in a later phase
    failed_logins: int = 0
    last_failed_at: datetime | None = None
    locked_until: datetime | None = None
    last_login_at: datetime | None = None
    invite_accepted_at: datetime | None = None
    preferred_language: str = "en"
    # User opt-in is separate from Superadmin permission; both and the master switch must be ON.
    auto_sso_enabled: bool = False
    auto_sso_allowed: bool = False
    kind: str = "staff"
    is_test: bool = False  # sandbox test account: mail stays between test accounts, data is purgeable
    reach: str = "all"
    phone_e164: str | None = None
    # Set while a staff-issued temporary password is the only way in; login refuses it after this.
    temp_password_expires_at: datetime | None = None

    class Settings:
        name = "users"


class RefreshToken(TimestampedDocument):
    user_id: PydanticObjectId
    token_hash: str
    expires_at: datetime  # TTL index (migration)
    revoked_at: datetime | None = None
    rotated_at: datetime | None = None  # set only when revoked by a normal rotation (not logout or force sign-out)
    grace_uses: int = 0
    user_agent: str | None = None
    family_id: str | None = None  # every token of one sign-in shares it, so a replay ends that sign-in only
    device_hash: str | None = None  # hash of the device id sent at sign-in; the token is refused from any other device
    replaced_by: str | None = None  # hash of the token issued when this one was rotated

    class Settings:
        name = "refresh_tokens"


class TrustedDevice(TimestampedDocument):
    """A device that may sign in with the password alone. Rows are never deleted, only revoked."""

    user_id: PydanticObjectId
    device_hash: str
    label: str | None = None  # user agent at first sign-in
    kind: str = "app"  # "app" or "browser": each has its own free places
    last_seen_at: datetime
    revoked_at: datetime | None = None

    class Settings:
        name = "trusted_devices"


class DeviceCode(TimestampedDocument):
    """The one-time code for one new device. Replaced when a newer one is sent."""

    user_id: PydanticObjectId
    device_hash: str
    code_hash: str
    sent_at: datetime
    expires_at: datetime  # TTL index (migration)
    attempts: int = 0

    class Settings:
        name = "device_codes"


class PasswordReset(TimestampedDocument):
    user_id: PydanticObjectId
    token_hash: str
    expires_at: datetime  # TTL index (migration)
    used_at: datetime | None = None
    superseded_at: datetime | None = None  # replaced by a newer link (shown to the person as such)
    purpose: str = "reset"  # reset | invite; used to prevent cross-purpose link redemption

    class Settings:
        name = "password_resets"


class AppHandoff(TimestampedDocument):
    """Short-lived, single-use bridge between two independent application sessions."""

    code_hash: str
    user_id: PydanticObjectId
    source_app: str
    target_app: str
    challenge: str | None = None
    mode: str = "manual"  # manual explicit switch or automatic cross-app SSO
    expires_at: datetime
    used_at: datetime | None = None
    ip_hash: str | None = None
    user_agent: str | None = None

    class Settings:
        name = "app_handoffs"
