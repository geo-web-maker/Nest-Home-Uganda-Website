import pytest

from app.modules.feedback import render
from app.modules.feedback.models import FeedbackForm, Question


def form(**kw) -> FeedbackForm:
    base = {
        "title": "Visit feedback",
        "slug": "visit-feedback",
        "description": "",
        "thank_you": "",
        "anonymous": True,
        "questions": [
            Question(id="a", type="rating", text="Overall", required=True),
            Question(id="b", type="score", text="Recommend"),
            Question(id="c", type="yes_no", text="On time"),
            Question(id="d", type="single_choice", text="Source", options=["Friend", "Radio"]),
            Question(id="e", type="multi_choice", text="Liked", options=["Kind", "Skilled"]),
            Question(id="f", type="short_text", text="Name"),
            Question(id="g", type="long_text", text="Comments"),
        ],
    }
    return FeedbackForm.model_construct(**{**base, **kw})


def test_every_question_type_renders_and_required_is_marked() -> None:
    markup = render.sample_html(form())
    for text in ("Overall", "Recommend", "On time", "Friend", "Skilled", "Name", "Comments"):
        assert text in markup
    assert markup.count("class=req") == 1
    assert markup.count('class="cell"') == 11


def test_text_from_people_is_escaped() -> None:
    markup = render.sample_html(form(title="<script>x</script>", description="a & b"))
    assert "<script>" not in markup
    assert "&lt;script&gt;" in markup and "a &amp; b" in markup


def test_privacy_line_follows_the_form() -> None:
    assert "anonymous" in render.sample_html(form(anonymous=True))
    assert "with your name" in render.sample_html(form(anonymous=False))


@pytest.mark.parametrize(("status", "word"), [("draft", "DRAFT"), ("closed", "CLOSED")])
def test_draft_and_closed_forms_are_stamped(status: str, word: str) -> None:
    assert f'class="wm wm-{status}">{word}<' in render.sample_html(form(status=status))


def test_open_form_has_no_watermark() -> None:
    assert 'class="wm' not in render.sample_html(form(status="open"))


def test_sample_pdf_is_a_pdf() -> None:
    pytest.importorskip("weasyprint")
    assert render.sample_pdf(form()).startswith(b"%PDF")
