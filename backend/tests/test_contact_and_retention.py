"""Short contact enquiries and application file cleanup. No database."""

from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.modules.applications.service import file_keys
from app.modules.enquiries import rules
from app.modules.enquiries.schemas import EnquiryCreate

BASE = {"name": "Mary Atim", "phone": "0787 499 988", "consent": True}


def test_the_contact_form_needs_only_name_and_phone() -> None:
    item = EnquiryCreate(**BASE, general=True)
    assert (item.relationship, item.service_ids, item.area) == (None, [], "")


def test_a_booking_still_needs_care_person_and_area() -> None:
    with pytest.raises(ValidationError) as error:
        EnquiryCreate(**BASE)
    assert {e["loc"][0] for e in error.value.errors()} == {"relationship", "service_ids", "area"}


def test_messages_leave_out_what_was_not_given() -> None:
    assert rules.whatsapp_message("Hello", [], "Mary", "", "N-1") == "Hello. Name: Mary. Ref: N-1."


def test_every_stored_file_is_listed_for_deletion() -> None:
    doc = SimpleNamespace(
        cv_file_key=None,
        registration_file_key="b",
        education=[SimpleNamespace(file_key="c"), SimpleNamespace(file_key=None)],
    )
    assert file_keys(doc) == ["b", "c"]
