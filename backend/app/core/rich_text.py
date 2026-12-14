"""Allow-list sanitiser for editor-written page and article text.

Plain text passes through unchanged. Text containing tags is rebuilt from an allow-list of tags,
attributes and a few inline styles, so stored HTML can never carry scripts, event handlers,
unsafe links or layout-breaking styles. Standard library only.
"""

from __future__ import annotations

import html
import re
from html.parser import HTMLParser
from typing import Any

ALLOWED_TAGS = frozenset(
    {"p", "br", "strong", "b", "em", "i", "u", "s", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "a", "span", "hr"}
)
DROP_CONTENT = frozenset({"script", "style", "iframe", "object", "embed", "svg", "form", "template", "noscript"})
VOID = frozenset({"br", "hr"})
STYLE_TAGS = frozenset({"p", "h2", "h3", "h4", "li", "blockquote", "span"})
LINK_SCHEMES = ("http://", "https://", "mailto:", "tel:")
MAX_CHARS = 200_000
_TAG_LIKE = re.compile(r"</?[a-zA-Z!]")
_COLOR = re.compile(r"^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*(?:,\s*[\d.]+\s*){2,3}\)|[a-zA-Z]{3,20})$")
_ALIGN = frozenset({"left", "center", "right", "justify"})


def looks_like_html(value: str) -> bool:
    return bool(_TAG_LIKE.search(value))


def _clean_style(value: str) -> str:
    kept: list[str] = []
    for declaration in value.split(";"):
        name, _, raw = declaration.partition(":")
        name, raw = name.strip().lower(), raw.strip()
        if name in {"color", "background-color"} and _COLOR.match(raw) and raw.lower() not in {"transparent", "inherit"}:
            kept.append(f"{name}: {raw}")
        elif name == "text-align" and raw.lower() in _ALIGN:
            kept.append(f"text-align: {raw.lower()}")
    return "; ".join(kept)


class _Cleaner(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.open: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in DROP_CONTENT:
            self.skip += 1
            return
        if self.skip or tag not in ALLOWED_TAGS:
            return
        parts = [tag]
        values = {name: (value or "") for name, value in attrs}
        if tag == "a":
            href = values.get("href", "").strip()
            if href.lower().startswith(LINK_SCHEMES) or href.startswith(("/", "#")):
                parts.append(f'href="{html.escape(href, quote=True)}"')
                if href.lower().startswith(("http://", "https://")):
                    parts.append('target="_blank" rel="noopener noreferrer"')
        if tag in STYLE_TAGS and "style" in values:
            style = _clean_style(values["style"])
            if style:
                parts.append(f'style="{html.escape(style, quote=True)}"')
        self.out.append("<" + " ".join(parts) + ">")
        if tag not in VOID:
            self.open.append(tag)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        if tag in ALLOWED_TAGS and tag not in VOID and not self.skip:
            self.handle_endtag(tag)

    def handle_endtag(self, tag: str) -> None:
        if tag in DROP_CONTENT:
            self.skip = max(0, self.skip - 1)
            return
        if self.skip or tag not in ALLOWED_TAGS or tag in VOID or tag not in self.open:
            return
        while self.open:
            top = self.open.pop()
            self.out.append(f"</{top}>")
            if top == tag:
                break

    def handle_data(self, data: str) -> None:
        if not self.skip:
            self.out.append(html.escape(data, quote=False))

    def close(self) -> None:  # noqa: D102
        super().close()
        while self.open:
            self.out.append(f"</{self.open.pop()}>")


def sanitize_rich_text(value: str) -> str:
    """Return `value` unchanged if it is plain text, otherwise its sanitised HTML."""
    if not value or not looks_like_html(value):
        return value
    cleaner = _Cleaner()
    cleaner.feed(value[:MAX_CHARS])
    cleaner.close()
    return "".join(cleaner.out).strip()


def sanitize_rich_map(value: Any) -> Any:
    """Sanitise every language of a `{lang: text}` mapping; other shapes pass through."""
    if isinstance(value, dict):
        return {key: sanitize_rich_text(text) if isinstance(text, str) else text for key, text in value.items()}
    return value
