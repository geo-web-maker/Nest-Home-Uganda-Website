from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from app.modules.field.schemas import TrackBatchIn, TrackPointIn


def _point(**over):
    base = dict(id="point-0001", client_op_id="trk-v1-1", device_time=datetime.now(UTC), elapsed_s=120)
    return TrackPointIn(**{**base, **over})


def test_point_accepts_a_fix_and_a_missing_fix():
    assert _point(lat=0.3476, lng=32.5825, accuracy_m=12).state == "good"
    assert _point(state="denied").lat is None


def test_point_rejects_impossible_coordinates():
    with pytest.raises(ValidationError):
        _point(lat=91, lng=0)


def test_batch_is_bounded():
    with pytest.raises(ValidationError):
        TrackBatchIn(points=[])
    with pytest.raises(ValidationError):
        TrackBatchIn(points=[_point(client_op_id=f"trk-{i:04d}-x") for i in range(101)])
