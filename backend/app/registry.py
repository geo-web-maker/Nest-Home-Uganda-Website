"""The one place that lists every Beanie model and every router.

New modules are added here and nowhere else in the app wiring.
"""

from collections.abc import Iterator

from beanie import Document
from fastapi import APIRouter
from fastapi.routing import APIRoute

from app.modules.activity import router as activity_router
from app.modules.agreements.models import Agreement, AgreementMessageTemplate, AgreementOtp, AgreementTemplate
from app.modules.agreements.router import admin_router as agreements_admin_router, public_router as agreements_public_router
from app.modules.app_releases.models import AppRelease
from app.modules.app_releases.router import public_router as app_bundles_public_router
from app.modules.app_releases.router import router as app_releases_api_router
from app.modules.applications import router as applications_router
from app.modules.applications.models import Application
from app.modules.areas import router as areas_router
from app.modules.areas.models import Area
from app.modules.billing.models import BillingDeletion, Invoice, Payment
from app.modules.billing.router import admin_router as billing_admin_router, public_router as billing_public_router
from app.modules.articles import router as articles_router
from app.modules.articles.models import Article
from app.modules.audit.models import AuditLog, ContentVersion
from app.modules.auth import router as auth_router
from app.modules.auth import handoff_router as auth_handoff_router
from app.modules.auth import auto_sso_router
from app.modules.auth.models import (
    AppHandoff,
    DeviceCode,
    PasswordReset,
    RefreshToken,
    TrustedDevice,
    User,
)
from app.modules.care_admin import router as care_admin_router
from app.modules.care_clients.models import CareClient
from app.modules.care_forms import router as care_forms_router
from app.modules.care_forms.models import CareFormCopyLog, CareFormInstance, CareFormSignature
from app.modules.care_ops import router as care_ops_router
from app.modules.care_ops.models import (
    CareAlert,
    CareConsent,
    CareDataRequest,
    CareInboxNotification,
    CareSetting,
    CareTimesheet,
    PushDelivery,
    SOSCase,
    SOSEvent,
)
from app.modules.clicks import router as clicks_router
from app.modules import content_transfer as content_transfer_router
from app.modules.clicks.models import ClickStat
from app.modules.dashboard import router as dashboard_router
from app.modules.enquiries import router as enquiries_router
from app.modules.enquiries.models import Enquiry
from app.modules.feedback import router as feedback_router
from app.modules.feedback.models import FeedbackForm, FeedbackInvite, FeedbackResponse
from app.modules.faqs import router as faqs_router
from app.modules.faqs.models import Faq
from app.modules.field import router as field_router
from app.modules.field_ops import router as field_ops_router
from app.modules.field_ops.models import SyncPushReceipt
from app.modules.flags.models import VisitFlag
from app.modules.guide_checks import router as guide_checks_router
from app.modules.guide_checks.models import GuideCheck, GuideClosure, GuideProgress
from app.modules.jobs import router as jobs_router
from app.modules.jobs.models import Job
from app.modules.mail import router as mail_router
from app.modules.push import router as push_diagnostics_router
from app.modules.media import router as media_router
from app.modules.media.models import Media
from app.modules.notifications.models import SmsLog
from app.modules.nurses import router as nurses_router
from app.modules.test_accounts import router as test_accounts_router
from app.modules.nurses.models import Device, NurseProfile
from app.modules.pages import router as pages_router
from app.modules.pages.models import ContentPage
from app.modules.places.models import CarePlace, PlaceStay
from app.modules.pricing import router as pricing_router
from app.modules.pricing.models import PricingBlock
from app.modules.reports import router as reports_router
from app.modules.services import router as services_router
from app.modules.services.models import Service
from app.modules.settings import router as settings_router
from app.modules.settings.models import SiteSetting
from app.modules.team import router as team_router
from app.modules.test_accounts.models import TestSandboxConfig
from app.modules.team.models import TeamMember
from app.modules.testimonials import router as testimonials_router
from app.modules.testimonials.models import Testimonial
from app.modules.users import router as users_router
from app.core.audit_throttle import AuditThrottle
from app.core.client_guard import ClientPolicy
from app.core.wake_state import WakeState
from app.modules.mail.unread_counter import MailUnread
from app.modules.visits.models import (
    Visit,
    VisitAnnotation,
    VisitEvent,
    VisitNote,
    VisitPhoto,
    VisitSyncTombstone,
    VisitTrackPoint,
)

API_PREFIX = "/api/v1"

DOCUMENT_MODELS: list[type[Document]] = [
    WakeState,
    AuditThrottle,
    ClientPolicy,
    MailUnread,
    User,
    RefreshToken,
    TrustedDevice,
    DeviceCode,
    PasswordReset,
    AppHandoff,
    AuditLog,
    ContentVersion,
    Service,
    Enquiry,
    FeedbackForm,
    FeedbackInvite,
    FeedbackResponse,
    ClickStat,
    SmsLog,
    TeamMember,
    Faq,
    Testimonial,
    Area,
    PricingBlock,
    Article,
    ContentPage,
    Media,
    Job,
    Application,
    SiteSetting,
    TestSandboxConfig,
    Agreement,
    AgreementOtp,
    AgreementTemplate,
    AgreementMessageTemplate,
    Invoice,
    BillingDeletion,
    Payment,
    GuideCheck,
    GuideClosure,
    GuideProgress,
]

CARE_DOCUMENT_MODELS: list[type[Document]] = [
    NurseProfile,
    Device,
    CareClient,
    CareFormInstance,
    CareFormSignature,
    CareFormCopyLog,
    CarePlace,
    PlaceStay,
    Visit,
    VisitEvent,
    VisitNote,
    VisitPhoto,
    VisitAnnotation,
    VisitSyncTombstone,
    VisitTrackPoint,
    VisitFlag,
    CareAlert,
    CareTimesheet,
    SOSCase,
    CareInboxNotification,
    CareDataRequest,
    CareSetting,
    SOSEvent,
    CareConsent,
    PushDelivery,
    SyncPushReceipt,
    AppRelease,
]

ROUTERS: list[APIRouter] = [
    auth_router.router,
    auth_router.admin_router,
    auth_handoff_router.router,
    auto_sso_router.router,
    auto_sso_router.admin_router,
    app_releases_api_router,
    app_bundles_public_router,
    services_router.public_router,
    services_router.admin_router,
    enquiries_router.public_router,
    enquiries_router.admin_router,
    feedback_router.public_router,
    feedback_router.admin_router,
    clicks_router.public_router,
    team_router.public_router,
    team_router.admin_router,
    faqs_router.public_router,
    faqs_router.admin_router,
    testimonials_router.public_router,
    testimonials_router.admin_router,
    areas_router.public_router,
    areas_router.admin_router,
    pricing_router.public_router,
    pricing_router.admin_router,
    articles_router.public_router,
    articles_router.admin_router,
    pages_router.public_router,
    pages_router.admin_router,
    media_router.router,
    media_router.public_router,
    jobs_router.public_router,
    jobs_router.admin_router,
    content_transfer_router.router,
    applications_router.public_router,
    applications_router.admin_router,
    settings_router.public_router,
    settings_router.admin_router,
    dashboard_router.router,
    reports_router.router,
    activity_router.router,
    users_router.public_router,
    users_router.admin_router,
    nurses_router.router,
    test_accounts_router.router,
    nurses_router.field_router,
    field_router.router,
    field_ops_router.router,
    care_admin_router.router,
    care_forms_router.router,
    care_forms_router.admin_router,
    care_ops_router.router,
    mail_router.router,
    push_diagnostics_router.router,
    agreements_admin_router,
    agreements_public_router,
    billing_admin_router,
    billing_public_router,
    guide_checks_router.router,
    guide_checks_router.admin_router,
]


def iter_api_routes() -> Iterator[tuple[str, APIRoute]]:
    """Every registered route with its full path. Used by tests to check scope coverage."""
    for router in ROUTERS:
        for route in router.routes:
            if isinstance(route, APIRoute):
                yield API_PREFIX + route.path, route
