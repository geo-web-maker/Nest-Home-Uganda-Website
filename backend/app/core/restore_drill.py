"""Automatic restore drill: prove the latest B2 backup can be restored and matches live data.

For each backup label the drill downloads the archive named by `latest.json`, checks its checksum,
decrypts it, restores it into a throwaway database, compares document counts with the backup's own
manifest, samples documents in both directions, then drops the throwaway database.

It fails on a wrong checksum, a count mismatch, or a live document that existed at backup time but
is missing from the restore. Documents edited or deleted since the backup are reported, not failed.
The MongoDB user must be allowed to create and drop a database.
"""

from __future__ import annotations

import asyncio
import json
import logging
import shutil
import tarfile
import tempfile
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.core.db_backup import _s3, decrypt_file, read_marker, sha256_file

log = logging.getLogger("app.restore_drill")

LABELS = ("primary", "care")
RESULTS = "restore_drills"
SCRATCH_PREFIX = "zzdrill_"
SAMPLE_SIZE = 20
BATCH = 500
STALE_SECONDS = 6 * 3600

drill_lock = asyncio.Lock()


def existed_at(document: Any, moment: datetime) -> bool:
    """True only when the document can be shown to predate `moment`."""
    made = getattr(document.get("_id"), "generation_time", None)
    made = made or document.get("created_at") or document.get("createdAt")
    if not isinstance(made, datetime):
        return False
    if made.tzinfo is None:
        made = made.replace(tzinfo=UTC)
    return made < moment


def _raw(database: Any, name: str) -> Any:
    from bson.codec_options import CodecOptions
    from bson.raw_bson import RawBSONDocument

    return database.get_collection(
        name, codec_options=CodecOptions(document_class=RawBSONDocument, tz_aware=True))


async def _restore(source: Path, scratch: Any, names: list[str]) -> dict[str, int]:
    from bson import decode_file_iter
    from bson.codec_options import CodecOptions
    from bson.raw_bson import RawBSONDocument

    options = CodecOptions(document_class=RawBSONDocument)
    counts: dict[str, int] = {}
    for name in names:
        target = _raw(scratch, name)
        batch: list[Any] = []
        with (source / f"{name}.bson").open("rb") as handle:
            for document in decode_file_iter(handle, codec_options=options):
                batch.append(document)
                if len(batch) >= BATCH:
                    await target.insert_many(batch)
                    batch = []
        if batch:
            await target.insert_many(batch)
        counts[name] = await target.count_documents({})
    return counts


async def _sample(collection: Any) -> list[Any]:
    cursor = await collection.aggregate([{"$sample": {"size": SAMPLE_SIZE}}])
    return [document async for document in cursor]


async def compare(live: Any, scratch: Any, names: list[str], taken_at: datetime) -> dict[str, Any]:
    out: dict[str, Any] = {"restored_checked": 0, "deleted_since": 0, "changed_since": 0,
                           "live_checked": 0, "missing": {}}
    for name in names:
        for document in await _sample(_raw(scratch, name)):
            out["restored_checked"] += 1
            current = await _raw(live, name).find_one({"_id": document["_id"]})
            if current is None:
                out["deleted_since"] += 1
            elif current.raw != document.raw:
                out["changed_since"] += 1
    live_names = await live.list_collection_names()
    for name in sorted(n for n in live_names if not n.startswith("system.") and n != RESULTS):
        for document in await _sample(_raw(live, name)):
            if not existed_at(document, taken_at):
                continue
            out["live_checked"] += 1
            if await _raw(scratch, name).find_one({"_id": document["_id"]}) is None:
                out["missing"][name] = out["missing"].get(name, 0) + 1
    return out


async def _drop_stale(client: Any) -> None:
    """Remove scratch databases left behind by a process that died mid-drill."""
    try:
        for name in await client.list_database_names():
            stamp = name.rsplit("_", 1)[-1]
            if name.startswith(SCRATCH_PREFIX) and stamp.isdigit() and time.time() - int(stamp) > STALE_SECONDS:
                await client.drop_database(name)
    except Exception as exc:
        log.warning("could not clean up old drill databases: %s", type(exc).__name__)


async def drill_one(label: str, live: Any, settings: Any) -> dict[str, Any]:
    client = _s3(settings.b2_endpoint, settings.b2_key, settings.b2_secret)
    marker = await asyncio.to_thread(read_marker, client, settings.backup_bucket, label)
    if marker is None:
        return {"status": "failed", "reason": "No backup marker was found in B2."}
    work = Path(tempfile.mkdtemp(prefix="nest-drill-"))
    scratch_name = f"{SCRATCH_PREFIX}{label}_{int(time.time())}"
    created = False
    base = {"backup_finished_at": marker["finishedAt"]}
    try:
        encrypted, archive, dump = work / "backup.enc", work / "backup.tar.gz", work / "dump"
        await asyncio.to_thread(client.download_file, settings.backup_bucket, marker["key"], str(encrypted))
        if await asyncio.to_thread(sha256_file, encrypted) != marker.get("sha256"):
            return {**base, "status": "failed", "reason": "Checksum does not match the backup marker."}
        await asyncio.to_thread(decrypt_file, encrypted, archive, settings.backup_passphrase)
        encrypted.unlink()

        def unpack() -> None:
            with tarfile.open(archive, "r:gz") as bundle:
                bundle.extractall(dump, filter="data")

        await asyncio.to_thread(unpack)
        archive.unlink()
        manifest = json.loads((dump / "manifest.json").read_text(encoding="utf-8"))
        names = sorted(n for n in manifest["counts"] if n != RESULTS)
        await _drop_stale(live.client)
        created = True
        scratch = live.client[scratch_name]
        restored = await _restore(dump / manifest["db"], scratch, names)
        mismatches = {n: {"expected": manifest["counts"][n], "restored": restored[n]}
                      for n in names if restored[n] != manifest["counts"][n]}
        checked = await compare(live, scratch, names, datetime.fromisoformat(manifest["createdAt"]))
        passed = not mismatches and not checked["missing"]
        return {**base, **checked, "status": "passed" if passed else "failed",
                "reason": None if passed else "Restored data does not match. See counts and missing documents.",
                "collections": len(names), "documents": sum(restored.values()), "mismatches": mismatches}
    except Exception as exc:
        log.exception("restore drill for %s failed", label)
        return {**base, "status": "failed", "reason": f"The drill could not finish ({type(exc).__name__})."}
    finally:
        shutil.rmtree(work, ignore_errors=True)
        if created:
            try:
                await live.client.drop_database(scratch_name)
            except Exception:
                log.error("could not drop drill database %s; remove it manually", scratch_name)


async def run_drills(settings: Any, *, trigger: str) -> dict[str, dict]:
    from app.core import db

    needed = (settings.b2_endpoint, settings.b2_key, settings.b2_secret, settings.backup_bucket,
              settings.backup_passphrase)
    if not all(needed):
        return {}
    targets = [("primary", db.get_database())]
    try:
        if settings.care_mongodb_db != settings.mongodb_db:
            targets.append(("care", db.get_care_database()))
    except RuntimeError:
        pass
    results: dict[str, dict] = {}
    async with drill_lock:
        for label, live in targets:
            result = {**await drill_one(label, live, settings), "label": label, "trigger": trigger,
                      "ran_at": datetime.now(UTC).isoformat()}
            results[label] = result
            await db.get_database()[RESULTS].insert_one(dict(result))
    return results


async def latest_drills() -> dict[str, dict | None]:
    from app.core import db

    rows = db.get_database()[RESULTS]
    return {label: await rows.find_one({"label": label}, {"_id": 0}, sort=[("ran_at", -1)])
            for label in LABELS}


RECENT_PASS_SECONDS = 3 * 24 * 3600


def drills_all_passed(drills: dict[str, dict | None], now: datetime | None = None) -> bool:
    """True when every label has a passed drill that ran in the last three days.

    The nightly job runs the drill, so a pass older than that means the job has stopped.
    """
    moment = now or datetime.now(UTC)
    for label in LABELS:
        row = drills.get(label)
        if not row or row.get("status") != "passed":
            return False
        try:
            ran = datetime.fromisoformat(str(row["ran_at"]))
        except (KeyError, ValueError):
            return False
        if ran.tzinfo is None:
            ran = ran.replace(tzinfo=UTC)
        if (moment - ran).total_seconds() > RECENT_PASS_SECONDS:
            return False
    return True
