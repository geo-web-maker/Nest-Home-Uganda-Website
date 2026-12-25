from datetime import UTC, datetime, timedelta

import pytest

from app.core.errors import ValidationFailed
from app.modules.feedback import rules
from app.modules.feedback.models import Answer, FeedbackResponse, Question
from app.modules.feedback.schemas import QuestionIn

QUESTIONS = [
    Question(id="a", type="rating", text="Overall", required=True),
    Question(id="b", type="score", text="Recommend"),
    Question(id="c", type="yes_no", text="On time"),
    Question(id="d", type="single_choice", text="Heard", options=["Friend", "Online"]),
    Question(id="e", type="multi_choice", text="Valued", options=["Staff", "Price"]),
    Question(id="f", type="long_text", text="Better"),
]


def response(minutes: int, **values: object) -> FeedbackResponse:
    base = datetime(2026, 1, 1, tzinfo=UTC) + timedelta(minutes=minutes)
    return FeedbackResponse.model_construct(  # pure rules: no database needed
        form_id="0" * 24,  # type: ignore[arg-type]
        created_at=base,
        answers=[Answer(question_id=k, value=v) for k, v in values.items()],  # type: ignore[arg-type]
    )


def test_slug_is_url_safe_and_never_empty() -> None:
    assert rules.slugify("Client Feedback, Dec 2026!") == "client-feedback-dec-2026"
    assert rules.slugify("???") == "feedback"


def test_valid_answers_are_accepted_and_blank_optional_ones_dropped() -> None:
    got = rules.check_answers(
        QUESTIONS, {"a": 5, "b": 9, "c": "yes", "d": "Online", "e": ["Staff"], "f": "  Good  "}
    )
    assert {x.question_id: x.value for x in got}["f"] == "Good"
    assert len(got) == 6
    assert [x.question_id for x in rules.check_answers(QUESTIONS, {"a": 4, "f": ""})] == ["a"]


@pytest.mark.parametrize(
    "bad",
    [{"a": 6}, {"a": True}, {"a": 4, "b": 11}, {"a": 4, "c": "maybe"}, {"a": 4, "d": "Radio"},
     {"a": 4, "e": ["Staff", "Staff"]}, {"a": 4, "f": "x" * 2001}, {}],
)  # fmt: skip
def test_bad_answers_are_refused(bad: dict) -> None:
    with pytest.raises(ValidationFailed):
        rules.check_answers(QUESTIONS, bad)


def test_unknown_question_id_is_refused() -> None:
    with pytest.raises(ValidationFailed):
        rules.check_answers(QUESTIONS, {"a": 5, "zzz": 1})


def test_missing_required_answer_names_the_question() -> None:
    with pytest.raises(ValidationFailed) as err:
        rules.check_answers(QUESTIONS, {"b": 3})
    assert err.value.fields == {"a": "Please answer this question."}


def test_summary_counts_averages_and_nps() -> None:
    rs = [
        response(1, a=5, b=10, c="yes", d="Friend", e=["Staff", "Price"], f="Great"),
        response(2, a=3, b=6, c="no", d="Friend", e=["Staff"], f="Slow"),
        response(3, a=4, b=9, c="yes", d="Online"),
    ]
    rows = rules.summarise(QUESTIONS, rs)
    assert rows[0]["average"] == 4.0 and rows[0]["counts"]["5"] == 1
    assert rows[2]["counts"] == {"yes": 2, "no": 1} and rows[2]["average"] == 0.67
    assert rows[3]["counts"] == {"Friend": 2, "Online": 1}
    assert rows[4]["counts"] == {"Staff": 2, "Price": 1}
    assert rows[5]["recent_text"] == ["Slow", "Great"]
    assert rules.net_promoter(QUESTIONS, rows) == 33  # 2 promoters, 1 detractor, of 3


def test_empty_summary_has_no_average() -> None:
    rows = rules.summarise(QUESTIONS, [])
    assert rows[0]["average"] is None and rules.net_promoter(QUESTIONS, rows) is None


def test_csv_neutralises_formulas_and_joins_multi_answers() -> None:
    qs = [Question(id="a", type="long_text", text="=Notes"), QUESTIONS[4]]
    out = rules.to_csv(qs, [response(1, a="=HYPERLINK(1)", e=["Staff", "Price"])])
    lines = out.splitlines()
    assert lines[0].startswith("Received (UTC),'=Notes")
    assert "'=HYPERLINK(1)" in lines[1] and "Staff; Price" in lines[1]


def test_choice_question_needs_two_different_options() -> None:
    with pytest.raises(ValueError):
        QuestionIn(type="single_choice", text="x", options=["only"])
    with pytest.raises(ValueError):
        QuestionIn(type="single_choice", text="x", options=["A", "a"])
    assert QuestionIn(type="long_text", text="x", options=["junk"]).options == []
