"""Queries only."""

from datetime import datetime
from typing import Any

from beanie import PydanticObjectId

from app.core.pagination import PageParams
from app.modules.feedback.models import FeedbackForm, FeedbackInvite, FeedbackResponse


async def get_form(form_id: str) -> FeedbackForm | None:
    if not PydanticObjectId.is_valid(form_id):
        return None
    return await FeedbackForm.get(PydanticObjectId(form_id))


async def get_form_by_slug(slug: str) -> FeedbackForm | None:
    return await FeedbackForm.find_one(FeedbackForm.slug == slug)


async def slug_taken(slug: str) -> bool:
    return await FeedbackForm.find_one(FeedbackForm.slug == slug) is not None


async def list_forms(page: PageParams, q: str | None) -> tuple[list[FeedbackForm], int]:
    flt: dict[str, Any] = {}
    if q:
        flt["title"] = {"$regex": q.replace("\\", "\\\\"), "$options": "i"}
    find = FeedbackForm.find(flt)
    total = await find.count()
    items = await find.sort("-created_at").skip(page.skip).limit(page.page_size).to_list()
    return items, total


async def response_counts(form_ids: list[PydanticObjectId]) -> dict[PydanticObjectId, int]:
    if not form_ids:
        return {}
    cursor = await FeedbackResponse.get_pymongo_collection().aggregate(
        [
            {"$match": {"form_id": {"$in": form_ids}}},
            {"$group": {"_id": "$form_id", "n": {"$sum": 1}}},
        ]
    )
    return {row["_id"]: row["n"] async for row in cursor}


async def count_responses(form_id: PydanticObjectId) -> int:
    return await FeedbackResponse.find(FeedbackResponse.form_id == form_id).count()


async def list_responses(
    form_id: PydanticObjectId, page: PageParams
) -> tuple[list[FeedbackResponse], int]:
    find = FeedbackResponse.find(FeedbackResponse.form_id == form_id)
    total = await find.count()
    items = await find.sort("-created_at").skip(page.skip).limit(page.page_size).to_list()
    return items, total


async def all_responses(form_id: PydanticObjectId, limit: int = 20_000) -> list[FeedbackResponse]:
    return (
        await FeedbackResponse.find(FeedbackResponse.form_id == form_id)
        .sort("created_at")
        .limit(limit)
        .to_list()
    )


async def delete_responses(form_id: PydanticObjectId) -> None:
    await FeedbackResponse.find(FeedbackResponse.form_id == form_id).delete()
    await delete_invites(form_id)


async def get_invite_by_token(form_id: PydanticObjectId, token: str) -> FeedbackInvite | None:
    return await FeedbackInvite.find_one(
        FeedbackInvite.form_id == form_id, FeedbackInvite.token == token
    )


async def find_open_invite(form_id: PydanticObjectId, client_id: str) -> FeedbackInvite | None:
    return await FeedbackInvite.find_one(
        {"form_id": form_id, "client_id": client_id, "used_at": None}
    )


async def list_invites(form_id: PydanticObjectId) -> list[FeedbackInvite]:
    return (
        await FeedbackInvite.find(FeedbackInvite.form_id == form_id).sort("-created_at").to_list()
    )


async def get_invite(form_id: PydanticObjectId, invite_id: str) -> FeedbackInvite | None:
    if not PydanticObjectId.is_valid(invite_id):
        return None
    doc = await FeedbackInvite.get(PydanticObjectId(invite_id))
    return doc if doc and doc.form_id == form_id else None


async def claim_invite(invite_id: PydanticObjectId, when: datetime) -> bool:
    """True for exactly one caller: a personal link can be answered once."""
    result = await FeedbackInvite.get_pymongo_collection().update_one(
        {"_id": invite_id, "used_at": None}, {"$set": {"used_at": when}}
    )
    return result.modified_count == 1


async def delete_invites(form_id: PydanticObjectId) -> None:
    await FeedbackInvite.find(FeedbackInvite.form_id == form_id).delete()
