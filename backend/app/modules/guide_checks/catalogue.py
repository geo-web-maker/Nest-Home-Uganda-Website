"""Every practice-tour section the owner must pass, per device.

Kept in step with the admin and nurse guide/tours.ts files by tests/test_guide_checks.py.
"""

ADMIN_TOUR_VERSION = 6

ADMIN_SECTIONS: tuple[str, ...] = (
    "/",
    "/app-center",
    "/enquiries",
    "/feedback",
    "/careers",
    "/applications",
    "/content",
    "/settings",
    "/users",
    "/permissions",
    "/reports",
    "/activity",
    "/mail",
    "/care/clients",
    "/care/places",
    "/care/nurses",
    "/care/visits",
    "/care/schedule",
    "/care/flags",
    "/care/team",
    "/agreements",
    "/billing",
    "/billing/receipts",
    "/care/dashboard",
    "/care/executive",
    "/care/map",
    "/care/alerts",
    "/care/timesheets",
    "/care/photos",
    "/care/reports/visits",
    "/care/notifications",
    "/care/sos",
    "/care/sos/history",
    "/care/on-call",
    "/care/sos-procedure",
    "/care/settings",
    "/care/setting-catalogue",
    "/care/data-retention",
    "/care/sms",
    "/care/readiness",
    "/care/data-requests",
    "/app-releases",
    "/backups",
    "/cross-app-auth",
    "/mail/shared",
    "/mail/settings",
    "/mail/clients",
    "/diagnostics",
)

NURSE_SECTIONS: dict[str, int] = {
    "today": 2,
    "visit-details": 2,
    "active-visit": 2,
    "notes-photos": 3,
    "care-forms": 3,
    "documents": 4,
    "history": 3,
    "timesheets": 3,
    "mail": 2,
    "offline": 2,
    "safety": 2,
    "profile": 2,
    "device-help": 2,
}

# A browser has to pass both apps; each Android app only its own.
TARGET_APPS: dict[str, tuple[str, ...]] = {
    "desktopBrowser": ("admin", "nurse"),
    "phoneBrowser": ("admin", "nurse"),
    "androidNurse": ("nurse",),
    "androidAdmin": ("admin",),
}


def sections(app: str) -> dict[str, int]:
    if app == "admin":
        return {key: ADMIN_TOUR_VERSION for key in ADMIN_SECTIONS}
    return dict(NURSE_SECTIONS) if app == "nurse" else {}


def required() -> list[tuple[str, str, str, int]]:
    """(target, app, key, version) for every box that must be ticked."""
    return [
        (target, app, key, version)
        for target, apps in TARGET_APPS.items()
        for app in apps
        for key, version in sections(app).items()
    ]
