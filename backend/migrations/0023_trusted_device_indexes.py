"""Indexes for trusted devices and their one-time codes. Idempotent."""

from pymongo import ASCENDING
from pymongo.asynchronous.database import AsyncDatabase


async def up(db: AsyncDatabase) -> None:
    for name in ("trusted_devices", "device_codes"):
        await db[name].create_index(
            [("user_id", ASCENDING), ("device_hash", ASCENDING)], unique=True, name="user_device_unique"
        )
    await db["device_codes"].create_index([("expires_at", ASCENDING)], expireAfterSeconds=0, name="expires_ttl")
