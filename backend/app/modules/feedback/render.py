"""A blank, printable sample of a feedback form, so people can see it before it opens.

Pure functions: `sample_html` builds the markup from a form, `sample_pdf` turns it into PDF bytes.
Every piece of text that came from a person is escaped before it goes into the markup.
"""

from __future__ import annotations

import html

from app.modules.agreements.blocks import MARK_SVG
from app.modules.feedback.models import FeedbackForm, Question

_MARK = MARK_SVG.replace("<svg ", '<svg width="30" height="33" ', 1)
_STAR = "&#9734;"  # outline star

_CSS = """
@page{size:A4;margin:16mm 16mm 18mm;@bottom-center{content:"Sample copy - not a live form  |  Page " counter(page) " of " counter(pages);
font:7.5pt Arial,Helvetica,sans-serif;color:#47615E}}
*{box-sizing:border-box}
body{font:10pt/1.45 Arial,Helvetica,sans-serif;color:#0B2E2A;margin:0}
.head{display:flex;align-items:center;gap:3mm;border-bottom:1.5pt solid #08675F;padding-bottom:4mm;margin-bottom:5mm}
.brand{font:700 13pt Georgia,serif;color:#08675F}
.tag{margin-left:auto;font:700 7.5pt Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;
border:1pt solid #47615E;color:#47615E;border-radius:10mm;padding:1mm 3mm}
h1{font:700 19pt Georgia,serif;margin:0 0 2mm}
.desc{color:#47615E;margin:0 0 3mm;white-space:pre-line}
.note{font-size:8.5pt;color:#47615E;margin:0 0 6mm}
.q{break-inside:avoid;margin:0 0 5mm}
.qt{font-weight:700;margin:0 0 2mm}
.n{color:#08675F;margin-right:1.5mm}
.req{color:#B3261E;font-weight:700;margin-left:1mm}
.stars{font-size:19pt;letter-spacing:3mm;color:#08675F;line-height:1}
.scale{display:flex;gap:1.5mm}
.cell{width:9mm;height:9mm;border:1pt solid #47615E;border-radius:2mm;text-align:center;line-height:8mm;font-size:9pt}
.ends{display:flex;justify-content:space-between;font-size:8pt;color:#47615E;margin-top:1mm;max-width:109mm}
.opt{margin:0 0 1.6mm;display:flex;align-items:center;gap:2.5mm}
.box{display:inline-block;width:4.2mm;height:4.2mm;border:1pt solid #47615E;flex:none}
.round{border-radius:50%}
.line{border-bottom:1pt solid #9BB3AF;height:8mm}
.area{border:1pt solid #9BB3AF;border-radius:2mm;height:24mm}
.wm{position:fixed;left:50%;top:50%;width:170mm;text-align:center;transform:translate(-50%,-50%) rotate(-30deg);
font:700 96pt Arial,Helvetica,sans-serif;letter-spacing:.08em;z-index:-1;pointer-events:none}
.wm-draft{color:rgba(179,107,0,.13)}
.wm-closed{color:rgba(179,38,30,.11)}
.thanks{margin-top:8mm;padding-top:4mm;border-top:1pt dashed #9BB3AF;color:#47615E;font-size:9pt}
"""


def _e(value: object) -> str:
    return html.escape("" if value is None else str(value), quote=True)


def _options(items: list[str], round_: bool) -> str:
    shape = "box round" if round_ else "box"
    return "".join(f'<div class="opt"><span class="{shape}"></span><span>{_e(o)}</span></div>' for o in items)


def _answer_area(q: Question) -> str:
    if q.type == "rating":
        return f'<div class="stars">{_STAR * 5}</div>'
    if q.type == "score":
        cells = "".join(f'<div class="cell">{i}</div>' for i in range(11))
        return f'<div class="scale">{cells}</div><div class="ends"><span>Not at all likely</span><span>Extremely likely</span></div>'
    if q.type == "yes_no":
        return _options(["Yes", "No"], round_=True)
    if q.type == "single_choice":
        return _options(q.options, round_=True)
    if q.type == "multi_choice":
        return _options(q.options, round_=False) + '<div class="ends"><span>Choose all that apply</span></div>'
    if q.type == "short_text":
        return '<div class="line"></div>'
    return '<div class="area"></div>'  # long_text


# Open forms get no watermark. A draft or closed form is stamped so a shared copy is never mistaken for a live one.
_WATERMARKS = {"draft": "DRAFT", "closed": "CLOSED"}


def _watermark(form: FeedbackForm) -> str:
    word = _WATERMARKS.get(form.status)
    return f'<div class="wm wm-{form.status}">{word}</div>' if word else ""


def sample_html(form: FeedbackForm) -> str:
    questions = "".join(
        f'<section class="q"><p class="qt"><span class="n">{i}.</span>{_e(q.text)}'
        f'{"<span class=req>*</span>" if q.required else ""}</p>{_answer_area(q)}</section>'
        for i, q in enumerate(form.questions, start=1)
    )
    privacy = "Your answers are anonymous." if form.anonymous else "Your answers are saved with your name."
    required = " * marks a question you must answer." if any(q.required for q in form.questions) else ""
    description = f'<p class="desc">{_e(form.description)}</p>' if form.description.strip() else ""
    thanks = f'<p class="thanks">{_e(form.thank_you)}</p>' if form.thank_you.strip() else ""
    return (
        f'<!doctype html><html><head><meta charset="utf-8"><title>{_e(form.title)}</title><style>{_CSS}</style></head><body>{_watermark(form)}'
        f'<div class="head">{_MARK}<span class="brand">Bloomwell</span><span class="tag">Sample</span></div>'
        f"<h1>{_e(form.title)}</h1>{description}"
        f'<p class="note">{_e(privacy)}{_e(required)}</p>{questions}{thanks}</body></html>'
    )


def sample_pdf(form: FeedbackForm) -> bytes:
    from weasyprint import HTML  # lazy import, as in billing/render.py

    return HTML(string=sample_html(form)).write_pdf()
