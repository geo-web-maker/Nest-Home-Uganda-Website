"""Encrypted MongoDB backups to Backblaze B2, run by the backend itself.

The always-on backend is the primary backup runner (see app/jobs.py). The GitHub workflow
`backup.yml` is a fallback: it reads the same marker object (`latest.json`) and does nothing when a
recent backup already exists, so GitHub minutes are only spent when the backend missed a night.

Format (restorable without this code):
* `<label>-<UTC stamp>.tar.gz.enc` is `openssl enc -aes-256-cbc -pbkdf2 -salt` of a tar.gz holding
  `<db>/<collection>.bson` and `<db>/<collection>.metadata.json` (the `mongodump` directory layout, so
  `mongorestore --drop <dir>` restores it).
* `<object>.sha256` holds the ciphertext checksum.
* `latest.json` per label is written last, only after the upload is verified. It is the single
  source of truth for "was a backup done recently".

pymongo/boto3/cryptography are imported lazily so the pure helpers can be tested without them.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import shutil
import tarfile
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

log = logging.getLogger("app.db_backup")

SALT_MAGIC = b"Salted__"
PBKDF2_ITERATIONS = 10000  # the `openssl enc -pbkdf2` default
MARKER_NAME = "latest.json"
DEFAULT_MAX_AGE_HOURS = 20.0


def prefix_for(label: str) -> str:
    return f"mongodb/{label}/"


def marker_key(label: str) -> str:
    return prefix_for(label) + MARKER_NAME


def object_key(label: str, now: datetime) -> str:
    stamp = now.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
    return f"{prefix_for(label)}{label}-{stamp}.tar.gz.enc"


def parse_marker(raw: bytes | str | None) -> dict[str, Any] | None:
    """A marker is only valid when it names an object and carries a finish time."""
    if not raw:
        return None
    try:
        data = json.loads(raw)
    except (ValueError, TypeError):
        return None
    if not isinstance(data, dict) or not data.get("key") or not data.get("finishedAt"):
        return None
    try:
        datetime.fromisoformat(str(data["finishedAt"]))
    except ValueError:
        return None
    return data


def marker_age(marker: dict[str, Any] | None, now: datetime | None = None) -> timedelta | None:
    if marker is None:
        return None
    now = now or datetime.now(UTC)
    finished = datetime.fromisoformat(str(marker["finishedAt"]))
    if finished.tzinfo is None:
        finished = finished.replace(tzinfo=UTC)
    return now - finished


def is_fresh(marker: dict[str, Any] | None, max_age_hours: float = DEFAULT_MAX_AGE_HOURS,
             now: datetime | None = None) -> bool:
    age = marker_age(marker, now)
    return age is not None and timedelta(0) <= age < timedelta(hours=max_age_hours)


def _openssl_key_iv(passphrase: str, salt: bytes) -> tuple[bytes, bytes]:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

    material = PBKDF2HMAC(algorithm=hashes.SHA256(), length=48, salt=salt,
                          iterations=PBKDF2_ITERATIONS).derive(passphrase.encode("utf-8"))
    return material[:32], material[32:]


def encrypt_file(source: Path, target: Path, passphrase: str) -> None:
    """AES-256-CBC with PBKDF2-SHA256, byte-compatible with `openssl enc -aes-256-cbc -pbkdf2 -d`."""
    from cryptography.hazmat.primitives import padding
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

    if not passphrase:
        raise RuntimeError("A backup passphrase is required; refusing an unencrypted backup")
    salt = os.urandom(8)
    key, iv = _openssl_key_iv(passphrase, salt)
    encryptor = Cipher(algorithms.AES(key), modes.CBC(iv)).encryptor()
    padder = padding.PKCS7(128).padder()
    with source.open("rb") as src, target.open("wb") as dst:
        dst.write(SALT_MAGIC + salt)
        for chunk in iter(lambda: src.read(1024 * 1024), b""):
            dst.write(encryptor.update(padder.update(chunk)))
        dst.write(encryptor.update(padder.finalize()) + encryptor.finalize())


def decrypt_file(source: Path, target: Path, passphrase: str) -> None:
    from cryptography.hazmat.primitives import padding
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

    with source.open("rb") as src, target.open("wb") as dst:
        header = src.read(16)
        if header[:8] != SALT_MAGIC:
            raise ValueError("Not an openssl salted file")
        key, iv = _openssl_key_iv(passphrase, header[8:])
        decryptor = Cipher(algorithms.AES(key), modes.CBC(iv)).decryptor()
        unpadder = padding.PKCS7(128).unpadder()
        for chunk in iter(lambda: src.read(1024 * 1024), b""):
            dst.write(unpadder.update(decryptor.update(chunk)))
        dst.write(unpadder.update(decryptor.finalize()) + unpadder.finalize())


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


async def dump_database(database: Any, db_name: str, out_dir: Path) -> dict[str, int]:
    """Write every collection as raw BSON plus index metadata (mongodump directory layout)."""
    from bson.codec_options import CodecOptions
    from bson.json_util import dumps as ejson_dumps
    from bson.raw_bson import RawBSONDocument

    target = out_dir / db_name
    target.mkdir(parents=True, exist_ok=True)
    counts: dict[str, int] = {}
    names = sorted(n for n in await database.list_collection_names() if not n.startswith("system."))
    for name in names:
        collection = database.get_collection(name, codec_options=CodecOptions(document_class=RawBSONDocument))
        total = 0
        with (target / f"{name}.bson").open("wb") as handle:
            cursor = collection.find({}, no_cursor_timeout=False)
            async for raw in cursor:
                handle.write(raw.raw)
                total += 1
        indexes = [ix async for ix in await collection.list_indexes()]
        (target / f"{name}.metadata.json").write_text(
            ejson_dumps({"options": {}, "indexes": [dict(i) for i in indexes]}), encoding="utf-8")
        counts[name] = total
    return counts


def build_archive(source_dir: Path, archive: Path) -> None:
    with tarfile.open(archive, "w:gz") as bundle:
        for child in sorted(source_dir.iterdir()):
            bundle.add(child, arcname=child.name)


def _s3(endpoint: str, key: str, secret: str):
    import boto3

    return boto3.client("s3", endpoint_url=endpoint, aws_access_key_id=key,
                        aws_secret_access_key=secret, region_name="us-east-1")


def read_marker(client: Any, bucket: str, label: str) -> dict[str, Any] | None:
    try:
        body = client.get_object(Bucket=bucket, Key=marker_key(label))["Body"].read()
    except Exception as exc:  # a missing marker simply means no backup is known
        code = getattr(exc, "response", {}).get("Error", {}).get("Code", "")
        if code not in ("NoSuchKey", "404", "NotFound"):
            log.warning("could not read backup marker for %s: %s", label, type(exc).__name__)
        return None
    return parse_marker(body)


def upload_verified(client: Any, bucket: str, encrypted: Path, key: str, digest: str,
                    marker: dict[str, Any]) -> None:
    """Upload, verify size, write checksum sidecar, and only then publish the marker."""
    uploaded: list[str] = []
    try:
        uploaded.append(key)
        client.upload_file(str(encrypted), bucket, key, ExtraArgs={"Metadata": {"sha256": digest}})
        head = client.head_object(Bucket=bucket, Key=key)
        if head.get("ContentLength") != encrypted.stat().st_size:
            raise RuntimeError("Uploaded backup failed size verification")
        client.put_object(Bucket=bucket, Key=key + ".sha256", Body=f"{digest}  {Path(key).name}\n".encode())
        uploaded.append(key + ".sha256")
        client.put_object(Bucket=bucket, Key=marker_key(marker["label"]),
                          Body=json.dumps(marker, sort_keys=True).encode(), ContentType="application/json")
    except Exception:
        for name in reversed(uploaded):
            try:
                client.delete_object(Bucket=bucket, Key=name)
            except Exception:
                log.warning("could not clean up incomplete backup object")
        raise


async def backup_one(*, label: str, database: Any, db_name: str, passphrase: str, endpoint: str,
                     key: str, secret: str, bucket: str, source: str, now: datetime | None = None) -> dict:
    """Dump, encrypt, upload and mark one database. Raises on any failure; marker is written last."""
    now = (now or datetime.now(UTC)).astimezone(UTC)
    work = Path(tempfile.mkdtemp(prefix="nest-backup-"))
    os.chmod(work, 0o700)
    try:
        counts = await dump_database(database, db_name, work / "dump")
        (work / "dump" / "manifest.json").write_text(json.dumps(
            {"label": label, "db": db_name, "createdAt": now.isoformat(), "counts": counts},
            sort_keys=True), encoding="utf-8")
        archive = work / "backup.tar.gz"
        await asyncio.to_thread(build_archive, work / "dump", archive)
        encrypted = work / "backup.tar.gz.enc"
        await asyncio.to_thread(encrypt_file, archive, encrypted, passphrase)
        archive.unlink()
        digest = await asyncio.to_thread(sha256_file, encrypted)
        object_name = object_key(label, now)
        marker = {"label": label, "key": object_name, "sha256": digest, "size": encrypted.stat().st_size,
                  "collections": len(counts), "documents": sum(counts.values()), "source": source,
                  "finishedAt": datetime.now(UTC).isoformat()}
        client = _s3(endpoint, key, secret)
        await asyncio.to_thread(upload_verified, client, bucket, encrypted, object_name, digest, marker)
        return marker
    finally:
        shutil.rmtree(work, ignore_errors=True)


async def run_backups(settings: Any, *, force: bool = False, now: datetime | None = None) -> dict[str, dict]:
    """Backend entry point: back up each configured database unless a fresh marker already exists."""
    from app.core import db

    if not (settings.b2_endpoint and settings.b2_key and settings.b2_secret and settings.backup_bucket):
        return {"_": {"status": "skipped", "reason": "Backblaze B2 is not configured"}}
    if not settings.backup_passphrase:
        return {"_": {"status": "skipped", "reason": "BACKUP_PASSPHRASE is not set"}}
    targets = [("primary", db.get_database(), settings.mongodb_db)]
    try:
        care = db.get_care_database()
    except RuntimeError:
        care = None
    if care is not None and settings.care_mongodb_db != settings.mongodb_db:
        targets.append(("care", care, settings.care_mongodb_db))
    client = _s3(settings.b2_endpoint, settings.b2_key, settings.b2_secret)
    results: dict[str, dict] = {}
    for label, database, db_name in targets:
        existing = await asyncio.to_thread(read_marker, client, settings.backup_bucket, label)
        if not force and is_fresh(existing, settings.backup_max_age_hours, now):
            results[label] = {"status": "skipped", "reason": "a recent backup already exists",
                              "finishedAt": existing["finishedAt"]}
            continue
        try:
            marker = await backup_one(label=label, database=database, db_name=db_name,
                                      passphrase=settings.backup_passphrase, endpoint=settings.b2_endpoint,
                                      key=settings.b2_key, secret=settings.b2_secret,
                                      bucket=settings.backup_bucket, source="backend", now=now)
            results[label] = {"status": "succeeded", **marker}
        except Exception as exc:
            log.exception("backup of %s failed", label)
            results[label] = {"status": "failed", "error": type(exc).__name__}
    return results


async def latest_status(settings: Any) -> dict[str, dict | None]:
    """Last known backup per database, for the admin status endpoint (no secrets, no object keys)."""
    if not (settings.b2_endpoint and settings.b2_key and settings.b2_secret and settings.backup_bucket):
        return {}
    client = _s3(settings.b2_endpoint, settings.b2_key, settings.b2_secret)
    out: dict[str, dict | None] = {}
    for label in ("primary", "care"):
        marker = await asyncio.to_thread(read_marker, client, settings.backup_bucket, label)
        out[label] = None if marker is None else {
            "finishedAt": marker["finishedAt"], "source": marker.get("source", "unknown"),
            "size": marker.get("size"), "documents": marker.get("documents")}
    return out


def _cli() -> int:  # pragma: no cover - used by the GitHub fallback workflow
    """`python app/core/db_backup.py <label>`: back up one database from environment variables."""
    import sys
    from pymongo import AsyncMongoClient

    label = sys.argv[1]
    env = os.environ
    uri = env["BACKUP_SOURCE_URI_" + label.upper()]
    db_name = env.get("BACKUP_SOURCE_DB_" + label.upper()) or {"primary": "nest_home_care",
                                                              "care": "nest_home_care_care"}[label]

    async def go() -> dict:
        client = AsyncMongoClient(uri, tz_aware=True, serverSelectionTimeoutMS=15000)
        try:
            return await backup_one(label=label, database=client[db_name], db_name=db_name,
                                    passphrase=env["BACKUP_PASSPHRASE"], endpoint=env["B2_ENDPOINT"],
                                    key=env["B2_KEY"], secret=env["B2_SECRET"], bucket=env["BACKUP_BUCKET"],
                                    source="github")
        finally:
            await client.close()

    marker = asyncio.run(go())
    print(f"Backup of {label} uploaded ({marker['documents']} documents).")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(_cli())
