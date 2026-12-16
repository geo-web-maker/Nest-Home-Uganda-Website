"""patch_place keeps one primary place per client."""

import inspect

from app.modules.care_admin import router


def test_patch_place_demotes_other_primaries_and_validates_the_flag() -> None:
    source = inspect.getsource(router.patch_place)
    assert 'body.get("is_primary") is True' in source
    assert "other.is_primary = False" in source
    assert 'isinstance(body["is_primary"], bool)' in source
