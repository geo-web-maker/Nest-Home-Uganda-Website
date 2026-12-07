"""Indexes for feedback forms and their responses. Idempotent."""

from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.database import AsyncDatabase


async def up(db: AsyncDatabase) -> None:
    await db["feedback_forms"].create_index([("slug", ASCENDING)], unique=True, name="slug_unique")
    await db["feedback_forms"].create_index([("created_at", DESCENDING)], name="created_at")
    await db["feedback_responses"].create_index(
        [("form_id", ASCENDING), ("created_at", DESCENDING)], name="form_created"
    )
    await db["feedback_invites"].create_index(
        [("token", ASCENDING)], unique=True, name="token_unique"
    )
    await db["feedback_invites"].create_index(
        [("form_id", ASCENDING), ("client_id", ASCENDING)], name="form_client"
    )
