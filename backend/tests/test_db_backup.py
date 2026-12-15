import json
import shutil
import subprocess
import tarfile
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.core import db_backup as b

NOW = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)


def marker(hours_ago: float) -> dict:
    return {"label": "primary", "key": "mongodb/primary/x.tar.gz.enc",
            "finishedAt": (NOW - timedelta(hours=hours_ago)).isoformat()}


def test_fresh_marker_is_skipped_and_old_one_is_not():
    assert b.is_fresh(marker(3), 20, NOW)
    assert not b.is_fresh(marker(21), 20, NOW)
    assert not b.is_fresh(None, 20, NOW)


def test_future_timestamp_is_not_trusted():
    assert not b.is_fresh(marker(-5), 20, NOW)


@pytest.mark.parametrize("raw", [None, b"", b"not json", b"[]", b'{"key":"k"}',
                                 b'{"key":"k","finishedAt":"nope"}'])
def test_bad_markers_count_as_no_backup(raw):
    assert b.parse_marker(raw) is None


def test_marker_roundtrip():
    assert b.parse_marker(json.dumps(marker(1)))["label"] == "primary"


def test_object_and_marker_keys():
    assert b.object_key("care", NOW) == "mongodb/care/care-20261215T120000Z.tar.gz.enc"
    assert b.marker_key("care") == "mongodb/care/latest.json"


def test_encrypt_decrypt_roundtrip(tmp_path: Path):
    src, enc, out = tmp_path / "a", tmp_path / "a.enc", tmp_path / "a.out"
    src.write_bytes(b"hello world" * 100000)
    b.encrypt_file(src, enc, "pass phrase")
    assert enc.read_bytes()[:8] == b"Salted__"
    b.decrypt_file(enc, out, "pass phrase")
    assert out.read_bytes() == src.read_bytes()
    with pytest.raises(Exception):
        b.decrypt_file(enc, tmp_path / "bad", "wrong")


def test_refuses_unencrypted(tmp_path: Path):
    src = tmp_path / "a"
    src.write_bytes(b"x")
    with pytest.raises(RuntimeError):
        b.encrypt_file(src, tmp_path / "b", "")


@pytest.mark.skipif(shutil.which("openssl") is None, reason="openssl not installed")
def test_openssl_can_decrypt_our_files(tmp_path: Path):
    src, enc, out = tmp_path / "a", tmp_path / "a.enc", tmp_path / "a.out"
    src.write_bytes(b"restore me" * 5000)
    b.encrypt_file(src, enc, "s3cret")
    subprocess.run(["openssl", "enc", "-d", "-aes-256-cbc", "-pbkdf2", "-in", str(enc), "-out", str(out),
                    "-pass", "pass:s3cret"], check=True)
    assert out.read_bytes() == src.read_bytes()


def test_archive_keeps_dump_layout(tmp_path: Path):
    (tmp_path / "dump" / "mydb").mkdir(parents=True)
    (tmp_path / "dump" / "mydb" / "c.bson").write_bytes(b"\x05\x00\x00\x00\x00")
    b.build_archive(tmp_path / "dump", tmp_path / "x.tar.gz")
    with tarfile.open(tmp_path / "x.tar.gz") as t:
        assert "mydb/c.bson" in t.getnames()


class FakeS3:
    def __init__(self, fail_head=False):
        self.objects, self.fail_head = {}, fail_head

    def upload_file(self, path, bucket, key, ExtraArgs=None):
        self.objects[key] = Path(path).read_bytes()

    def head_object(self, Bucket, Key):
        return {"ContentLength": 0 if self.fail_head else len(self.objects[Key])}

    def put_object(self, Bucket, Key, Body, **kw):
        self.objects[Key] = Body

    def delete_object(self, Bucket, Key):
        self.objects.pop(Key, None)


def test_marker_is_written_last_and_only_on_success(tmp_path: Path):
    enc = tmp_path / "e"
    enc.write_bytes(b"data")
    m = {**marker(0), "label": "primary"}
    ok = FakeS3()
    b.upload_verified(ok, "bk", enc, "mongodb/primary/o.enc", "abc", m)
    assert "mongodb/primary/latest.json" in ok.objects
    bad = FakeS3(fail_head=True)
    with pytest.raises(RuntimeError):
        b.upload_verified(bad, "bk", enc, "mongodb/primary/o.enc", "abc", m)
    assert bad.objects == {}  # no marker, no partial object: GitHub will see "no recent backup"


async def test_run_backups_skips_when_fresh(monkeypatch):
    from types import SimpleNamespace

    from app.core import db

    s = SimpleNamespace(b2_endpoint="e", b2_key="k", b2_secret="s", backup_bucket="bk",
                        backup_passphrase="p", mongodb_db="main", care_mongodb_db="care",
                        backup_max_age_hours=20)
    monkeypatch.setattr(db, "get_database", lambda: object())
    monkeypatch.setattr(db, "get_care_database", lambda: object())
    monkeypatch.setattr(b, "_s3", lambda *a: object())
    monkeypatch.setattr(b, "read_marker", lambda c, bk, label: marker(2))
    called = []

    async def boom(**kw):
        called.append(kw)
        return {"finishedAt": NOW.isoformat()}

    monkeypatch.setattr(b, "backup_one", boom)
    results = await b.run_backups(s, now=NOW)
    assert {r["status"] for r in results.values()} == {"skipped"} and not called
    results = await b.run_backups(s, force=True, now=NOW)
    assert len(called) == 2


async def test_run_backups_needs_passphrase():
    from types import SimpleNamespace

    s = SimpleNamespace(b2_endpoint="e", b2_key="k", b2_secret="s", backup_bucket="bk", backup_passphrase="")
    assert (await b.run_backups(s))["_"]["status"] == "skipped"
