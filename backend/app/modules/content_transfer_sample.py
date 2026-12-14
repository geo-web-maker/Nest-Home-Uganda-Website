"""Sample archive content and the generated FIELD_GUIDE.md for the content ZIP.

Every sample record is an unpublished draft so importing the sample never puts text live
by accident. IDs are fixed so the sample demonstrates links between records.
"""

from __future__ import annotations

import base64
from typing import Any

SVC_ID = "64b000000000000000000001"
SVC_REL_ID = "64b000000000000000000002"
MEDIA_ID = "64b0000000000000000000a1"

# 1x1 transparent PNG: a valid, tiny placeholder image for assets/media/.
SAMPLE_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)


def _en(text: str) -> dict[str, str]:
    return {"en": text}


def sample_collections() -> dict[str, list[dict[str, Any]]]:
    return {
        "services": [
            {
                "id": SVC_ID,
                "slug": "sample-elder-care",
                "name": _en("Sample: Elder care"),
                "summary": _en("One or two sentences shown on the services list."),
                "number": 1,
                "hero_label": _en("Elder care"),
                "hero_headline": _en("Care with dignity at home."),
                "hero_lead": _en("A short paragraph under the page headline."),
                "facts": [{"label": "Visits", "value": "Daily or weekly"}],
                "who_for": [{"title": "Older adults", "text": "Who this service suits."}],
                "includes": [{"title": "Personal care", "text": "What a visit covers."}],
                "how_often": _en("Daily, weekly or as needed."),
                "photo_media_id": MEDIA_ID,
                "hero_image_url": "",
                "icon_key": None,
                "related": [SVC_REL_ID],
                "seo_title": _en("Elder care at home | Sample"),
                "seo_description": _en("Search-result description, about 150 characters."),
                "sort_order": 1,
                "published": False,
            },
            {
                "id": SVC_REL_ID,
                "slug": "sample-newborn-care",
                "name": _en("Sample: Newborn care"),
                "summary": _en("A second service, linked from the first through `related`."),
                "number": 2,
                "sort_order": 2,
                "published": False,
            },
        ],
        "team": [
            {
                "name": "Sample Nurse",
                "role": _en("Registered nurse"),
                "qualification": _en("BSc Nursing"),
                "registration_number": "UNMC-0000",
                "bio": _en("Two or three sentences about this person."),
                "photo_media_id": MEDIA_ID,
                "sort_order": 1,
                "published": False,
            }
        ],
        "faqs": [
            {
                "question": _en("Sample: How quickly can a nurse visit?"),
                "answer": _en("Answer text. Linked to a service through service_id."),
                "service_id": SVC_ID,
                "sort_order": 1,
                "published": False,
            }
        ],
        "testimonials": [
            {
                "first_name": "Sample",
                "area": "Kampala",
                "quote": _en("Replace with a real quote. Only publish with permission."),
                "permission_received": False,
                "approved": False,
            }
        ],
        "areas": [{"name": "Sample Area", "sort_order": 1, "aliases": ["Sample Alias"]}],
        "pricing": [
            {
                "key": "sample-visit",
                "tag": _en("From"),
                "title": _en("Sample visit"),
                "text": _en("What the price covers."),
                "price_text": _en("UGX 0"),
                "show": False,
                "sort_order": 1,
            }
        ],
        "articles": [
            {
                "slug": "sample-article",
                "title": _en("Sample article"),
                "body": _en("Article body.\n\nSeparate paragraphs with a blank line."),
                "image_media_id": MEDIA_ID,
                "published_at": None,
            }
        ],
        "pages": [
            {
                "key": "about_story",
                "title": _en("Our story"),
                "body": _en('<h2>Our story</h2><p>First paragraph with <strong>bold</strong> and <span style="color: #08675F">colour</span>.</p><p style="text-align: center">Centred second paragraph.</p>'),
                "published": False,
            }
        ],
        "careers": [
            {
                "title": _en("Sample: Home care nurse"),
                "department": "clinical",
                "location": "Kampala",
                "type": "full_time",
                "description": _en("Role description."),
                "requirements": _en("Requirements."),
                "closes_on": "2030-12-31",
                "registration_required": True,
                "published": False,
                "show_closing": True,
            }
        ],
    }


def sample_media() -> list[dict[str, Any]]:
    return [
        {
            "id": MEDIA_ID,
            "storage_key": "media/sample.png",
            "public_url": "",
            "variants": {},
            "alt_text": _en("Describe the image for screen readers."),
            "mime": "image/png",
            "size_bytes": len(SAMPLE_PNG),
            "width": 1,
            "height": 1,
            "uploaded_by": None,
            "asset": f"assets/media/{MEDIA_ID}.png",
        }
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
