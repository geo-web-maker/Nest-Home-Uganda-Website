"""Sample archive content and the generated FIELD_GUIDE.md for the content ZIP.

Every sample record is an unpublished draft so importing the sample never puts text live
by accident. IDs are fixed so the sample demonstrates links between records.
"""

from __future__ import annotations

import base64
from typing import Any

SVC_ID = "64b000000000000000000001"
SVC_REL_ID = "64b000000000000000000002"
SVC_3_ID = "64b000000000000000000003"
MEDIA_ID = "64b0000000000000000000a1"
MEDIA_ID_2 = "64b0000000000000000000a2"

# 1x1 transparent PNG: a valid, tiny placeholder image for assets/media/.
SAMPLE_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)


def _en(text: str) -> dict[str, str]:
    return {"en": text}


def _svc(id_, slug, number, name, label, headline, lead, fact, who, inc, often, related, media=None):
    return {
        "id": id_,
        "slug": slug,
        "name": _en(name),
        "summary": _en(f"{name}: one or two sentences shown on the services list."),
        "number": number,
        "hero_label": _en(label),
        "hero_headline": _en(headline),
        "hero_lead": _en(lead),
        "facts": [{"label": "Visits", "value": fact}, {"label": "Where", "value": "At home"}],
        "who_for": [{"title": who[0], "text": who[1]}, {"title": "Families", "text": "Who else this service supports."}],
        "includes": [{"title": inc[0], "text": inc[1]}, {"title": "Reporting", "text": "A short note after each visit."}],
        "how_often": _en(often),
        "photo_media_id": media,
        "hero_image_url": "",
        "icon_key": None,
        "related": related,
        "seo_title": _en(f"{name} at home | Sample"),
        "seo_description": _en("Search-result description, about 150 characters. Say what the service is and where."),
        "sort_order": number,
        "published": False,
    }


def sample_collections() -> dict[str, list[dict[str, Any]]]:
    return {
        "services": [
            _svc(SVC_ID, "sample-elder-care", 1, "Sample: Elder care", "Elder care", "Care with dignity at home.",
                 "A short paragraph under the page headline.", "Daily or weekly", ("Older adults", "Who this service suits."),
                 ("Personal care", "What a visit covers."), "Daily, weekly or as needed.", [SVC_REL_ID, SVC_3_ID], MEDIA_ID),
            _svc(SVC_REL_ID, "sample-newborn-care", 2, "Sample: Newborn care", "Newborn care", "Gentle support for new families.",
                 "Linked from the first service through `related`.", "Weekly", ("New mothers", "Support after birth."),
                 ("Feeding help", "Latching, positioning and routines."), "Weekly for the first month.", [SVC_ID], MEDIA_ID_2),
            _svc(SVC_3_ID, "sample-post-surgery-care", 3, "Sample: Post-surgery care", "Recovery", "Recover safely at home.",
                 "Wound care and rehabilitation after a hospital stay.", "As prescribed", ("Surgical patients", "Anyone discharged."),
                 ("Wound care", "Dressings and monitoring."), "As the surgeon advises.", [SVC_ID]),
        ],
        "team": [
            {"name": "Sample Nurse", "role": _en("Registered nurse"), "qualification": _en("BSc Nursing"),
             "registration_number": "UNMC-0000", "bio": _en("Two or three sentences about this person."),
             "photo_media_id": MEDIA_ID, "sort_order": 1, "published": False},
            {"name": "Sample Midwife", "role": _en("Midwife"), "qualification": _en("Diploma in Midwifery"),
             "registration_number": "UNMC-0001", "bio": _en("Newborn and postnatal specialist."),
             "photo_media_id": MEDIA_ID_2, "sort_order": 2, "published": False},
            {"name": "Sample Coordinator", "role": _en("Care coordinator"), "qualification": _en("BA Social Work"),
             "registration_number": None, "bio": _en("Plans visits. No registration number is needed."),
             "photo_media_id": None, "sort_order": 3, "published": False},
        ],
        "faqs": [
            {"question": _en("Sample: How quickly can a nurse visit?"), "answer": _en("Answer text. Linked to a service through service_id."),
             "service_id": SVC_ID, "sort_order": 1, "published": False},
            {"question": _en("Sample: Can I book for a parent abroad?"), "answer": _en("Yes. Family can book and receive updates."),
             "service_id": SVC_ID, "sort_order": 2, "published": False},
            {"question": _en("Sample: Do you help with breastfeeding?"), "answer": _en("Yes, as part of newborn care."),
             "service_id": SVC_REL_ID, "sort_order": 3, "published": False},
            {"question": _en("Sample: How do I pay?"), "answer": _en("A general FAQ: service_id is null so it shows everywhere."),
             "service_id": None, "sort_order": 4, "published": False},
        ],
        "testimonials": [
            {"first_name": "Sample", "area": "Kampala", "quote": _en("Replace with a real quote. Only publish with permission."),
             "permission_received": False, "approved": False},
            {"first_name": "Example", "area": "Entebbe", "quote": _en("A second quote. Permission is on file; approve it in the admin."),
             "permission_received": True, "approved": False},
            {"first_name": "Demo", "area": "Mukono", "quote": _en("A third quote. Approve it in the admin once permission is on file."),
             "permission_received": True, "approved": False},
        ],
        "areas": [
            {"name": "Sample Area", "sort_order": 1, "aliases": ["Sample Alias", "Sample Alias Two"]},
            {"name": "Sample Town", "sort_order": 2, "aliases": ["Sample Town Centre"]},
            {"name": "Sample Suburb", "sort_order": 3, "aliases": []},
            {"name": "Sample District", "sort_order": 4, "aliases": ["Sample Old Name"]},
        ],
        "pricing": [
            {"key": "sample-visit", "tag": _en("From"), "title": _en("Sample visit"), "text": _en("What the price covers."),
             "price_text": _en("UGX 0"), "show": False, "sort_order": 1},
            {"key": "sample-daily", "tag": _en("Daily"), "title": _en("Sample daily care"), "text": _en("Several hours of care each day."),
             "price_text": _en("UGX 0 / day"), "show": False, "sort_order": 2},
            {"key": "sample-monthly", "tag": _en("Monthly"), "title": _en("Sample monthly plan"), "text": _en("A package for ongoing care."),
             "price_text": _en("Ask for a quote"), "show": False, "sort_order": 3},
        ],
        "articles": [
            {"slug": "sample-article", "title": _en("Sample article"),
             "body": _en("Article body.\n\nSeparate paragraphs with a blank line."),
             "image_media_id": MEDIA_ID, "published_at": None},
            {"slug": "sample-rich-article", "title": _en("Sample article with formatting"),
             "body": _en('<h2>A heading</h2><p>Text with <strong>bold</strong>, <em>italic</em> and a <a href="https://example.com">link</a>.</p>'
                         '<ul><li>First point</li><li>Second point</li></ul><blockquote>A short quote.</blockquote>'),
             "image_media_id": MEDIA_ID_2, "published_at": None},
        ],
        "pages": [
            {"key": "about_story", "title": _en("Our story"),
             "body": _en('<h2>Our story</h2><p>First paragraph with <strong>bold</strong> and <span style="color: #08675F">colour</span>.</p>'
                         '<p style="text-align: center">Centred second paragraph.</p>'), "published": False},
            {"key": "about_credentials", "title": _en("Credentials"),
             "body": _en("<h2>Credentials</h2><p>Registrations, licences and memberships.</p><ul><li>Licence number</li><li>Nursing council registration</li></ul>"),
             "published": False},
            {"key": "privacy", "title": _en("Privacy notice"),
             "body": _en("<h2>Privacy</h2><p>How personal information is collected and used.</p><h3>Your rights</h3><p>Ask us to correct or delete your data.</p>"),
             "published": False},
        ],
        "careers": [
            {"title": _en("Sample: Home care nurse"), "department": "clinical", "location": "Kampala", "type": "full_time",
             "description": _en("Role description."), "requirements": _en("Requirements."), "closes_on": "2030-12-31",
             "registration_required": True, "published": False, "show_closing": True},
            {"title": _en("Sample: Care assistant"), "department": "care", "location": "Entebbe", "type": "part_time",
             "description": _en("Helps with daily living."), "requirements": _en("Experience in care."), "closes_on": None,
             "registration_required": False, "published": False, "show_closing": False},
            {"title": _en("Sample: Office administrator"), "department": "admin", "location": "Kampala", "type": "contract",
             "description": _en("Scheduling and records."), "requirements": _en("Organised and friendly."), "closes_on": "2030-06-30",
             "registration_required": False, "published": False, "show_closing": True},
        ],
    }


def sample_media() -> list[dict[str, Any]]:
    return [
        {
            "id": media_id,
            "storage_key": f"media/sample-{index}.png",
            "public_url": "",
            "variants": {},
            "alt_text": _en(alt),
            "mime": "image/png",
            "size_bytes": len(SAMPLE_PNG),
            "width": 1,
            "height": 1,
            "uploaded_by": None,
            "asset": f"assets/media/{media_id}.png",
        }
        for index, (media_id, alt) in enumerate(
            ((MEDIA_ID, "Describe the image for screen readers."), (MEDIA_ID_2, "A second image, used by a service and an article.")), start=1
        )
    ]


def sample_settings_overrides() -> dict[str, dict[str, Any]]:
    """Values that differ from the defaults, to show the shape of each group."""
    return {
        "about": {
            "mission": "SAMPLE: one or two sentences on why the company exists.",
            "vision": "SAMPLE: one sentence on what the company wants to be known for.",
            "values": [{"title": "Sample value", "text": "A sentence explaining it."}],
        },
        "text": {"overrides": {"site.about.title": "SAMPLE: replaces the About page headline"}},
    }


_GROUP_NOTES = {
    "business": "Contact details, social links and the location strip shown in header, footer and contact actions.",
    "home": "Home page headline, buttons, lead, arches and promise cards, and section switches.",
    "about": "Mission, vision and values on the About page. Blank = section hidden.",
    "text": "`overrides` maps a text key (see Admin > Settings > Site text) to replacement copy.",
    "forms": "Booking form options, consent and thank-you text.",
    "theme": "Brand colours (six-digit hex, contrast-checked), logo and favicon URLs.",
    "seo": "Home page title and description, Google Business link, indexing switch.",
    "site": "Language options and hero images per public page.",
}


def field_guide(
    models: tuple[tuple[str, type[Any]], ...],
    defaults: dict[str, Any],
    groups: tuple[str, ...],
    text_keys: dict[str, str] | None = None,
) -> str:
    lines = [
        "# Field guide",
        "",
        "How to fill each file in this archive. `content/<collection>.json` is a list of records.",
        "Omit `id` to create a new record; keep an `id` (24 hex characters) to update that record or to",
        "restore it with the same id. `created_at`, `updated_at`, `revision_id` and `deleted_at` are ignored.",
        "Text typed `{string: string}` is multilingual: use language codes, e.g. `{\"en\": \"Hello\"}`; `en` is the fallback.",
        "",
    ]
    for name, model in models:
        lines += [f"## content/{name}.json", "", "| Field | Type | Required |", "|---|---|---|"]
        for field, info in model.model_fields.items():
            if field in {"id", "revision_id", "created_at", "updated_at", "deleted_at"}:
                continue
            kind = str(info.annotation).replace("typing.", "").replace("<class '", "").replace("'>", "")
            lines.append(f"| `{field}` | `{kind}` | {'yes' if info.is_required() else 'no'} |")
        lines.append("")
    lines += ["## settings/site.json", "", "One object per group; each key is a setting name without its group prefix.", ""]
    for group in groups:
        lines += [f"### {group}", "", _GROUP_NOTES.get(group, ""), "", "| Setting | Default |", "|---|---|"]
        for key, value in sorted(defaults.items()):
            if key.startswith(f"{group}."):
                shown = str(value).replace("|", "\\|").replace("\n", " ")
                lines.append(f"| `{key.split('.', 1)[1]}` | `{shown[:80]}` |")
        lines.append("")
    if text_keys:
        lines += [
            "## Site text keys (settings `text` > `overrides`)",
            "",
            "Put any key below in `overrides` with your own wording. Remove it to restore the built-in text.",
            "",
            "| Key | Built-in text |",
            "|---|---|",
        ]
        for key, value in sorted(text_keys.items()):
            lines.append(f"| `{key}` | {value.replace('|', chr(92) + '|').replace(chr(10), ' ')} |")
        lines.append("")
    return "\n".join(lines) + "\n"


TEXT_STYLES_GUIDE = """# Text and styling guide

Long text (page bodies and article bodies) is stored as HTML written by the admin text editor and cleaned
by the server. Everything below is kept; anything else is removed on import.

## Tags
`p`, `br`, `strong`/`b`, `em`/`i`, `u`, `s`, `h2`, `h3`, `h4`, `ul`, `ol`, `li`, `blockquote`, `hr`, `a`, `span`.

## Inline styles (on `p`, `h2`-`h4`, `li`, `blockquote`, `span`)
- `color` and `background-color`: a hex value such as `#0B2E2A`, an `rgb()` value or a colour name.
- `text-align`: `left`, `center`, `right` or `justify`.

## Links
`https:`, `http:`, `mailto:` and `tel:` links, plus `/page` and `#anchor`. Other links lose their address.

## Plain text
A body without tags is shown as paragraphs separated by blank lines.

## Site-wide styling
`styles/theme.css` lists the brand colours and logo/favicon addresses currently set. Change them in
`settings/site.json` under `theme`; `styles/theme.css` is a reference copy and is not read on import.
"""


def theme_css(theme: dict[str, Any]) -> str:
    """Reference stylesheet of the colours set in the admin (variables the public site applies)."""
    lines = [":root {"]
    for name in ("forest", "gold", "leaf", "mint"):
        value = theme.get(name)
        if isinstance(value, str) and value:
            lines.append(f"  --{name}: {value};")
    lines.append("}")
    for key in ("logo", "favicon"):
        value = theme.get(key)
        lines.append(f"/* {key}: {value or '(not set)'} */")
    return "\n".join(lines) + "\n"
