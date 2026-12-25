from types import SimpleNamespace

from app.modules.billing.router import agreement_option


def test_agreement_option_copies_known_fields_and_leaves_the_rest_blank() -> None:
    agreement = SimpleNamespace(
        reference="AGR-1",
        status="completed",
        fields={
            "client__name": SimpleNamespace(value="Mary Kisakye"),
            "schedule_a__care_start_date": SimpleNamespace(value="2026-12-01"),
        },
    )
    option = agreement_option(agreement)
    assert option["client_name"] == "Mary Kisakye"
    assert option["service_start"] == "2026-12-01"
    assert option["client_email"] == "" and option["program"] == ""
