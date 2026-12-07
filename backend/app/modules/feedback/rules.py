"""Pure rules: slugs, answer checks, summaries and CSV. No database access."""

import csv
import io
import re
import secrets
from collections import Counter
from collections.abc import Sequence

from app.core.errors import ValidationFailed
from app.modules.feedback.models import Answer, FeedbackResponse, Question

_SLUG_BAD = re.compile(r"[^a-z0-9]+")
MAX_TEXT = 2000


def slugify(title: str) -> str:
    base = _SLUG_BAD.sub("-", title.lower()).strip("-")[:50].strip("-")
    return base or "feedback"


def with_suffix(slug: str) -> str:
    return f"{slug}-{secrets.token_hex(2)}"


def new_question_id(taken: set[str]) -> str:
    while True:
        candidate = "q" + secrets.token_hex(3)
        if candidate not in taken:
            return candidate


def _is_empty(value: object) -> bool:
    return value is None or value == "" or value == []


def check_answers(questions: Sequence[Question], given: dict[str, object]) -> list[Answer]:
    """Return clean answers or raise ValidationFailed with a message per question id."""
    known = {q.id for q in questions}
    errors: dict[str, str] = {}
    for qid in given:
        if qid not in known:
            raise ValidationFailed("We couldn't send that. Please reload the page and try again.")
    clean: list[Answer] = []
    for q in questions:
        value = given.get(q.id)
        if _is_empty(value):
            if q.required:
                errors[q.id] = "Please answer this question."
            continue
        try:
            clean.append(Answer(question_id=q.id, value=_check_one(q, value)))
        except ValueError as exc:
            errors[q.id] = str(exc)
    if errors:
        raise ValidationFailed("Please check your answers.", errors)
    if not clean:
        raise ValidationFailed("Please answer at least one question.")
    return clean


def _check_one(q: Question, value: object) -> str | int | list[str]:
    if q.type in ("rating", "score"):
        lo, hi = (1, 5) if q.type == "rating" else (0, 10)
        if isinstance(value, bool) or not isinstance(value, int) or not lo <= value <= hi:
            raise ValueError(f"Choose a number from {lo} to {hi}.")
        return value
    if q.type == "yes_no":
        if value not in ("yes", "no"):
            raise ValueError("Choose yes or no.")
        return str(value)
    if q.type == "single_choice":
        if not isinstance(value, str) or value not in q.options:
            raise ValueError("Choose one of the options.")
        return value
    if q.type == "multi_choice":
        if (
            not isinstance(value, list)
            or not all(isinstance(v, str) and v in q.options for v in value)
            or len(set(value)) != len(value)
        ):
            raise ValueError("Choose from the options.")
        return list(value)
    if not isinstance(value, str):
        raise ValueError("Enter some text.")
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value).strip()
    if len(text) > MAX_TEXT:
        raise ValueError(f"Please use at most {MAX_TEXT} characters.")
    return text


def summarise(questions: Sequence[Question], responses: Sequence[FeedbackResponse]) -> list[dict]:
    by_q: dict[str, list[tuple[object, FeedbackResponse]]] = {q.id: [] for q in questions}
    for r in responses:
        for a in r.answers:
            if a.question_id in by_q:
                by_q[a.question_id].append((a.value, r))
    out: list[dict] = []
    for q in questions:
        rows = by_q[q.id]
        values = [v for v, _ in rows]
        item: dict = {
            "question_id": q.id,
            "type": q.type,
            "text": q.text,
            "answered": len(values),
            "average": None,
            "counts": {},
            "recent_text": [],
        }
        if q.type in ("rating", "score"):
            lo, hi = (1, 5) if q.type == "rating" else (0, 10)
            c = Counter(int(v) for v in values)  # type: ignore[call-overload]
            item["counts"] = {str(n): c.get(n, 0) for n in range(lo, hi + 1)}
            item["average"] = round(sum(c.elements()) / len(values), 2) if values else None
        elif q.type == "yes_no":
            c = Counter(str(v) for v in values)
            item["counts"] = {"yes": c.get("yes", 0), "no": c.get("no", 0)}
            item["average"] = round(c.get("yes", 0) / len(values), 2) if values else None
        elif q.type in ("single_choice", "multi_choice"):
            c = Counter()
            for v in values:
                c.update(v if isinstance(v, list) else [v])  # type: ignore[arg-type]
            item["counts"] = {o: c.get(o, 0) for o in q.options}
        else:
            ordered = sorted(rows, key=lambda p: p[1].created_at, reverse=True)
            item["recent_text"] = [str(v) for v, _ in ordered[:10]]
        out.append(item)
    return out


def net_promoter(questions: Sequence[Question], summary: list[dict]) -> int | None:
    """Percent promoters (9-10) minus percent detractors (0-6) for the first score question."""
    for q, s in zip(questions, summary, strict=True):
        if q.type == "score" and s["answered"]:
            counts = s["counts"]
            total = s["answered"]
            promoters = sum(counts.get(str(n), 0) for n in (9, 10))
            detractors = sum(counts.get(str(n), 0) for n in range(0, 7))
            return round((promoters - detractors) * 100 / total)
    return None


def _safe_cell(value: str) -> str:
    """Stop a spreadsheet from running a typed answer as a formula."""
    return "'" + value if value[:1] in ("=", "+", "-", "@", "\t", "\r") else value


def to_csv(
    questions: Sequence[Question],
    responses: Sequence[FeedbackResponse],
    named: bool = False,
) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    head = [
        "Received (UTC)",
        *(["Client"] if named else []),
        *[_safe_cell(q.text) for q in questions],
    ]
    w.writerow(head)
    for r in responses:
        got = {a.question_id: a.value for a in r.answers}
        row = [r.created_at.strftime("%Y-%m-%d %H:%M")]
        if named:
            row.append(_safe_cell(r.client_name or ""))
        for q in questions:
            v = got.get(q.id, "")
            row.append(_safe_cell("; ".join(v) if isinstance(v, list) else str(v)))
        w.writerow(row)
    return buf.getvalue()
