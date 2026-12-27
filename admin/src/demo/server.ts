import { createDemoFetch, type DemoRoute } from '../../../shared/guide/fakeServer';
import type { CareRow } from '../features/admin/care/careScreenTypes';
import type { MailSetting } from '../features/admin/mail/settings';
import type { JobAdmin } from '../features/admin/jobs/types';
import type { ApplicationDetail } from '../features/admin/applications/types';

type DemoClient = CareRow & { id: string; display_name: string; notes_for_nurse: string; status: string };
/** A made-up point in Kampala district, different each time practice starts. */
const kampala = (from: number, to: number) => Number((from + Math.random() * (to - from)).toFixed(4));

const today = new Date();
const day = (offset: number) => { const value = new Date(today); value.setDate(value.getDate() + offset); return value.toISOString(); };
const clients: [DemoClient, DemoClient, ...DemoClient[]] = [
  { id: 'DEMO-CLIENT-001', display_name: 'Demo Asha Patient', notes_for_nurse: 'Demo care instructions for practice.', status: 'active', phone: '+00000000001', created_at: day(-30) },
  { id: 'DEMO-CLIENT-002', display_name: 'Demo Daniel Patient', notes_for_nurse: 'Demo care instructions for practice.', status: 'active', phone: '+00000000002', created_at: day(-18) },
];
const nurses: [CareRow, CareRow, ...CareRow[]] = [
  { id: 'DEMO-NURSE-001', user_id: 'DEMO-USER-003', display_name: 'Demo Nurse One', status: 'active', role: 'Nurse', supervisor_name: 'Demo Supervisor' },
  { id: 'DEMO-NURSE-002', user_id: 'DEMO-USER-002', display_name: 'Demo Nurse Two', status: 'active', role: 'Nurse', supervisor_name: 'Demo Supervisor' },
];
const visits: [CareRow, CareRow, ...CareRow[]] = [
  { id: 'DEMO-VISIT-001', client_id: clients[0].id, client_name: clients[0].display_name, nurse_id: nurses[0].id, nurse_name: nurses[0].display_name, status: 'scheduled', scheduled_start: day(0), scheduled_end: day(0), type: 'Personal care', place_name: 'Demo Home One', created_at: day(-1) },
  { id: 'DEMO-VISIT-002', client_id: clients[1].id, client_name: clients[1].display_name, nurse_id: nurses[1].id, nurse_name: nurses[1].display_name, status: 'scheduled', scheduled_start: day(1), scheduled_end: day(1), type: 'Wellbeing visit', place_name: 'Demo Home Two', created_at: day(-1) },
];
const flags: CareRow[] = [{ id: 'DEMO-FLAG-001', client_id: clients[0].id, client_name: clients[0].display_name, type: 'Care plan review', status: 'open', reason: 'Demo flag for practice review', created_at: day(-2) }];
const alerts: CareRow[] = [{ id: 'DEMO-ALERT-001', type: 'Visit update', severity: 'normal', status: 'open', client_name: clients[0].display_name, nurse_name: nurses[0].display_name, created_at: day(-1), details: 'Demo alert record. No live notification is sent.' }];
const timesheets: CareRow[] = [{ id: 'DEMO-TIMESHEET-001', nurse_id: nurses[0].id, nurse_name: nurses[0].display_name, period_start: day(-7), period_end: day(0), hours: 12.5, status: 'submitted' }];
const photos: CareRow[] = [{ id: 'DEMO-PHOTO-001', visit_id: 'DEMO-VISIT-001', client_id: clients[0].id, status: 'available', captured_at: day(-1), description: 'Demo photo metadata only. No image is loaded.' }];
const sos: CareRow[] = [{ id: 'DEMO-SOS-001', nurse_id: nurses[0].id, status: 'sent', created_at: day(-1), details: 'Fictional practice SOS case. No contact or notification is made.' }];
const baseRows: CareRow[] = [
  { id: 'DEMO-RECORD-001', display_name: 'Demo record one', name: 'Demo record one', label: 'Demo record one', title: 'Demo record one', status: 'active', created_at: day(-1) },
  { id: 'DEMO-RECORD-002', display_name: 'Demo record two', name: 'Demo record two', label: 'Demo record two', title: 'Demo record two', status: 'review', created_at: day(-3) },
];
const demoEnquiry = {
  id: 'DEMO-ENQUIRY-001',
  reference: 'DEMO-ENQUIRY-001',
  name: 'Demo Family Contact',
  phone_e164: '+00000000004',
  phone_raw: '000000004',
  email: 'family@example.invalid',
  area: 'Demo Area',
  services: [{ service_id: 'DEMO-SERVICE-001', name: 'Home care' }],
  status: 'new' as 'new' | 'contacted' | 'assessment_booked' | 'care_started' | 'not_proceeding' | 'spam',
  source: 'manual' as const,
  assigned_to: null as string | null,
  created_at: day(-1),
  closed_at: null as string | null,
  consent: false,
  first_contacted_at: null as string | null,
  language: 'en',
  not_proceeding_reason: null as string | null,
  note: 'Fictional enquiry record for guided practice.',
  preferred_start: 'later' as const,
  relationship: 'parent' as const,
  events: [{ at: day(-1), data: {}, kind: 'created', text: 'Fictional demo enquiry created.', user_id: null as string | null }],
};
const demoEnquiries = [demoEnquiry];

type DemoNurseDetails = {
  person: { name: string; email: string; phone_e164: string; is_active: boolean; dual_account: boolean };
  profile: {
    user_id: string; staff_number: string; staff_number_provisional: boolean; supervisor_id: string | null;
    team_id: string | null; active: boolean; phone_e164: string; last_seen_at: string;
    app_version: string; battery_pct: number; adhoc_override: boolean | null;
    consent_versions: Record<string, string>; unmc_number: string | null; unmc_category: string | null;
    unmc_licence_expiry: string | null; unmc_verified_by: string | null; unmc_verified_at: string | null;
  };
  devices: Array<{ device_id: string; platform: string; registered_at: string; revoked_at: string | null; push_token_updated_at: string | null; has_push_token: boolean }>;
  consents: Array<{ type: string; version: string; source: string; accepted_at: string }>;
};
const nurseDetails: Record<string, DemoNurseDetails> = {
  'DEMO-USER-003': {
    person: { name: 'Demo Nurse One', email: 'nurse@example.invalid', phone_e164: '+00000000005', is_active: true, dual_account: false },
    profile: {
      user_id: 'DEMO-USER-003', staff_number: 'DEMO-STAFF-001', staff_number_provisional: false,
      supervisor_id: 'DEMO-USER-001', team_id: 'DEMO-TEAM-001', active: true,
      phone_e164: '+00000000005', last_seen_at: day(-1), app_version: '0.0.0-demo', battery_pct: 82,
      adhoc_override: null, consent_versions: { field: 'demo-v1' }, unmc_number: null,
      unmc_category: null, unmc_licence_expiry: null, unmc_verified_by: null, unmc_verified_at: null,
    },
    devices: [{ device_id: 'DEMO-DEVICE-001', platform: 'android', registered_at: day(-14), revoked_at: null, push_token_updated_at: null, has_push_token: false }],
    consents: [{ type: 'field', version: 'demo-v1', source: 'demo-practice', accepted_at: day(-14) }],
  },
};

const adminUsers = [
  { id: 'DEMO-USER-001', name: 'Demo Administrator', email: 'admin@example.invalid', is_active: true, status: 'active', is_superadmin: true, scopes: ['dashboard:view', 'clients:read', 'users:read'] },
  { id: 'DEMO-USER-002', name: 'Demo Read-only User', email: 'readonly@example.invalid', is_active: true, status: 'active', is_superadmin: false, scopes: ['dashboard:view', 'clients:read'] },
];
const autoSsoUsers = [
  { id: 'DEMO-USER-001', name: 'Demo Administrator', email: 'admin@example.invalid', active: true, is_superadmin: true, auto_sso_enabled: false, auto_sso_allowed: false, effective_enabled: false },
  { id: 'DEMO-USER-002', name: 'Demo Read-only User', email: 'readonly@example.invalid', active: true, is_superadmin: false, auto_sso_enabled: false, auto_sso_allowed: false, effective_enabled: false },
];
let autoSsoMasterEnabled = false;
const agreements = [{ id: 'DEMO-AGREEMENT-001', reference: 'DEMO-AGREEMENT-001', client_name: clients[0].display_name, status: 'draft', created_at: day(-2), clauses: [], delivery: {} }];
const invoices: [Record<string, unknown> & { id: string }, ...Array<Record<string, unknown> & { id: string }>] = [{ id: 'DEMO-INVOICE-001', reference: 'DEMO-INVOICE-001', client_name: clients[0].display_name, status: 'draft', total: 125, currency: 'USD', issue_date: day(-1).slice(0, 10), lines: [] }];
const receipts = [{ id: 'DEMO-RECEIPT-001', reference: 'DEMO-RECEIPT-001', invoice_id: invoices[0].id, amount: 50, currency: 'USD', status: 'recorded', paid_at: day(-1) }];
const mailboxes = [{
  id: 'DEMO-MAILBOX-001',
  local_part: 'practice',
  email: 'practice@example.invalid',
  address: 'practice@example.invalid',
  display_name: 'Demo Practice Mailbox',
  unread: 1,
  members: [{ user_id: 'DEMO-USER-002', role: 'read_only', name: 'Demo Read-only User', email: 'readonly@example.invalid', is_active: true, missing: false }],
}];
const mailSettings: MailSetting[] = [
  { key: 'mail.enabled', group: 'General', label: 'Mail enabled', help: 'Turns mail on for the practice environment.', type: 'boolean', default: false, value: false, is_secret: false },
  { key: 'mail.max_attachment_mb', group: 'Limits', label: 'Largest attachment (MB)', help: 'Maximum size for one attachment.', type: 'integer', default: 10, value: 10, is_secret: false, minimum: 1, maximum: 50 },
  { key: 'mail.blocked_extensions', group: 'Limits', label: 'Blocked extensions', help: 'File extensions blocked from practice mail.', type: 'list', default: ['exe'], value: ['exe', 'bat'], is_secret: false },
];
const messages = [{ id: 'DEMO-MESSAGE-001', subject: 'Demo visit coordination', from: 'practice@example.invalid', to: ['nurse@example.invalid'], status: 'received', received_at: day(-1), body: 'This is fictional practice mail. Do not send real messages from the demo.', mailbox_message_id: 'DEMO-MESSAGE-001', message_id: 'DEMO-MESSAGE-001', folder: 'inbox', from_address: 'family@example.invalid', from_name: 'Demo Family Contact', snippet: 'This is fictional practice mail.', body_format: 'plain', body_text: 'This is fictional practice mail. Do not send real messages from the demo.', recipients: [{ kind: 'to', address: 'practice@example.invalid' }], attachments: [], origin: 'internal', is_read: false, is_starred: false }];
type DemoSetting = { id: string; type: string; group: string; source: string; value: unknown; default: unknown; required_before_go_live: boolean; overridable_at: string[] };
const settings: DemoSetting[] = [
  { id: 'sos.on_call_contacts', type: 'json', group: 'safety', source: 'demo fixture', value: { primary: 'Demo On-call Contact' }, default: { primary: 'Demo On-call Contact' }, required_before_go_live: true, overridable_at: ['organisation'] },
  { id: 'sos.on_call_roster', type: 'json', group: 'safety', source: 'demo fixture', value: { enabled: true, entries: [{ name: 'Demo On-call Contact', role: 'Responder', phone: '+00000000003', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '08:00', end: '17:00' }] }, default: { enabled: true, entries: [] }, required_before_go_live: true, overridable_at: ['organisation'] },
  { id: 'sos.procedure', type: 'text', group: 'safety', source: 'demo fixture', value: 'Demo emergency procedure: follow the organisation-approved live procedure. This text is fictional.', default: 'Use the organisation-approved emergency procedure.', required_before_go_live: true, overridable_at: ['organisation'] },
  { id: 'retention.photos_months', type: 'integer', group: 'retention', source: 'demo fixture', value: 12, default: 12, required_before_go_live: false, overridable_at: ['organisation'] },
  { id: 'sms.monthly_cap', type: 'integer', group: 'sms', source: 'demo fixture', value: 0, default: 1000, required_before_go_live: false, overridable_at: ['organisation'] },
  { id: 'sms.test_number', type: 'text', group: 'sms', source: 'demo fixture', value: '+00000000000', default: '', required_before_go_live: false, overridable_at: ['organisation'] },
];
const activity = [{ id: 'DEMO-ACTIVITY-001', at: day(-1), user_name: 'Demo Administrator', action: 'reviewed', item_type: 'client', item_label: clients[0].display_name }];
const drills: Array<{ id: string; at: string; outcome: unknown; notes: unknown; actor_id: string }> = [{ id: 'DEMO-DRILL-001', at: day(-3), outcome: 'passed', notes: 'Fictional demonstration record.', actor_id: 'DEMO-USER-001' }];



const jobs: JobAdmin[] = [{
  id: 'DEMO-JOB-001',
  title: { en: 'Demo Care Assistant' },
  department: 'care',
  department_label: '',
  registration_section: null,
  location: 'Demo Area',
  type: 'full_time',
  description: { en: 'Fictional role description for guided practice. This is not a live vacancy.' },
  requirements: { en: 'Review the fictional requirements and compare them with the role criteria.' },
  closes_on: day(14).slice(0, 10),
  registration_required: false,
  show_closing: true,
  published: false,
  closed_at: null,
  applicants_count: 1,
  created_at: day(-5),
  updated_at: day(-1),
}];
const demoApplication: ApplicationDetail = {
  id: 'DEMO-APPLICATION-001',
  name: 'Demo Applicant',
  job_id: 'DEMO-JOB-001',
  job_title: 'Demo Care Assistant',
  experience_years: 3,
  stage: 'received',
  rating: null,
  applied_at: day(-2),
  phone_e164: '+00000000006',
  email: 'applicant@example.invalid',
  registration_number: 'DEMO-REG-001',
  qualification: 'Demo qualification',
  area: 'Demo Area',
  availability: 'Practice availability only',
  cover_note: 'Fictional applicant profile for tour practice.',
  cv_file_name: 'No CV supplied',
  cv_available: false,
  education: [{ id: 'DEMO-EDUCATION-001', level: 'certificate', level_label: 'Certificate', institution: 'Demo Training Centre', year: 2022, course: 'Care Practice', result: 'Completed', subjects: '', file_name: 'No document supplied', file_available: false }],
  experience: [{ employer: 'Demo Care Service', role: 'Care assistant', start: '2022-01', end: '', current: true, description: 'Fictional practice experience.' }],
  registration_expiry: undefined,
  registration_file_name: undefined,
  registration_file_available: false,
  decline_reason: null,
  answers: { availability: 'Practice only', preferred_area: 'Demo Area' },
  events: [{ at: day(-2), text: 'Fictional demo application received.', user_name: 'Demo Recruitment Team' }],
};
type DemoBuildRun = { id: number; run_number: number | null; tag: string; name: string; state: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'; created_at: string | null; updated_at: string | null; url: string | null };
const demoBuildRuns: DemoBuildRun[] = [{ id: 1, run_number: 1, tag: 'demo-admin-web-0.0.0', name: 'Demo admin web preview', state: 'succeeded', created_at: day(-1), updated_at: day(-1), url: null }];
const demoBuildVersions = {
  apps: {
    nurse: { current: '0.0.0-demo', current_apk: '0.0.0-demo', current_web: '0.0.0-demo', next: { apk: '1.0.0', web: '0.0.1' } },
    admin: { current: '0.0.0-demo', current_apk: '0.0.0-demo', current_web: '0.0.0-demo', next: { apk: '1.0.0', web: '0.0.1' } },
  },
};
const demoSmsSettings = {
  provider: 'demo', sender_id: 'NESTDEMO', message_category: 'info', staff_enabled: false,
  visitor_enabled: false, visitor_text: 'Demo message preview only.', daily_limit: 10,
  monthly_cap: 0, test_number: '+00000000000', test_message_only: true,
  delivery_receipts_supported: false,
};

const siteSettings = [
  { key: 'business.name', value: 'Demo Nest Home Care' },
  { key: 'business.email', value: 'hello@example.invalid' },
  { key: 'business.phone', value: '+00000000000' },
];

const list = (items: unknown[]) => ({ items, total: items.length, page: 1, page_size: 25, ready: true });
const accepted = (body?: unknown) => ({ status: 'accepted', practice: true, item: body ?? null });
const routes: DemoRoute[] = [
  { method: 'GET', path: /^\/public\/services(?:\/[^/]+)?$/, handle: () => [] },
  { method: 'GET', path: /^\/admin\/settings(\/(sms|system))?$/, handle: () => siteSettings.map((entry) => ({ ...entry })) },
  { method: 'GET', path: /^\/auth\/app-access$/, handle: () => ({ nurse: { allowed: false, url: null, android_package: '', apk_available: false }, admin: { allowed: true, url: null, android_package: '', apk_available: false }, handoff_enabled: false, suggestions_allowed: false, automatic_sso: { master_enabled: false, user_enabled: false, admin_allowed: false, effective_enabled: false } }) },
  { method: 'GET', path: /^\/admin\/dashboard$/, handle: () => ({ stats: { new_enquiries_this_week: 2, unanswered_over_reminder_minutes: 1, reminder_minutes: 30, applications_waiting: 1, care_started_this_month: 2 }, enquiries_per_day: [{ date: day(-2).slice(0, 10), count: 1 }, { date: day(-1).slice(0, 10), count: 2 }], needs_reply: [{ id: 'DEMO-ENQUIRY-001', name: 'Demo Website Enquiry', service: 'Home care', area: 'Demo Area' }], applications_waiting_by_job: [{ job_id: 'DEMO-JOB-001', job_title: 'Demo Care Assistant', count: 1 }], enquiries_by_status: [{ label: 'new', count: 1 }, { label: 'contacted', count: 2 }], top_services: [{ label: 'Home care', count: 3 }], top_areas: [{ label: 'Demo Area', count: 3 }] }) },
  { method: 'GET', path: /^\/admin\/care\/dashboard$/, handle: () => ({ visit_counts: { scheduled: 2, in_progress: 1, completed: 3, missed: 0, cancelled: 0 }, open_alerts: alerts.length, critical_alerts: 0, on_call_now: 1, on_call_schedule_enabled: true, on_call_schedule_matches: 1, on_call_schedule_gap: false, as_of: new Date().toISOString() }) },
  { method: 'GET', path: /^\/admin\/care\/last-seen$/, handle: () => list([{ nurse_id: 'DEMO-NURSE-001', visit_id: 'DEMO-VISIT-001', captured_at: day(-1), lat: kampala(0.28, 0.36), lng: kampala(32.55, 32.63), accuracy_m: 50, verification: 'demo-fixture', event_type: 'check_in' }]) },
  { method: 'GET', path: /^\/admin\/care\/clients$/, handle: () => list(clients) },
  { method: 'POST', path: /^\/admin\/care\/clients$/, handle: (_match, body) => { const row = body as Partial<DemoClient> | undefined; const client: DemoClient = { id: `DEMO-CLIENT-${String(clients.length + 1).padStart(3, '0')}`, display_name: String(row?.display_name ?? 'Demo new patient'), notes_for_nurse: String(row?.notes_for_nurse ?? ''), status: 'active' }; clients.push(client); return accepted(client); } },
  { method: 'GET', path: /^\/admin\/care\/(nurses|visits|flags|team|photos|alerts|timesheets|sos|reports\/visits|notifications)$/, handle: (match) => list(({ nurses, visits, flags, team: nurses, photos, alerts, timesheets, sos, 'reports/visits': visits, notifications: [ { id: 'DEMO-NOTIFICATION-001', channel: 'in-app', status: 'delivered', created_at: day(-1), message: 'Demo notification record.' } ] } as Record<string, unknown[]>)[match[1]!] ?? baseRows) },
  { method: 'GET', path: /^\/admin\/care\/sos\/drills$/, handle: () => list(drills) },
  { method: 'POST', path: /^\/admin\/care\/sos\/drills$/, handle: (_match, body) => { const row = body as Record<string, unknown> | undefined; const drill = { id: `DEMO-DRILL-${drills.length + 1}`, at: new Date().toISOString(), outcome: row?.outcome ?? 'passed', notes: row?.notes ?? 'Demo drill', actor_id: 'DEMO-USER-001' }; drills.unshift(drill); return accepted(drill); } },
  { method: 'GET', path: /^\/admin\/care\/sos\/([^/]+)\/follow$/, handle: () => ({ active: false, until: null, snapshots: [] }) },
  { method: 'POST', path: /^\/admin\/care\/sos\/([^/]+)\/(acknowledge|resolve)$/, handle: (match) => { const row = sos.find((item) => item.id === match[1]); if (row) row.status = match[2] === 'resolve' ? 'resolved' : 'acknowledged'; return accepted(); } },
  { method: 'GET', path: /^\/admin\/care\/clients\/([^/]+)\/(places|stays)$/, handle: (_match) => list([{ id: 'DEMO-PLACE-001', label: 'Demo Home One', address_text: 'Demo location only', is_primary: true, client_id: clients[0].id }]) },
  { method: 'POST', path: /^\/admin\/care\/clients\/([^/]+)\/(places|stays)$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/care\/visits\/([^/]+)$/, handle: (match) => ({ visit: visits.find((row) => row.id === match[1]) ?? visits[0], events: [], notes: [], flags: [], photos: [], annotations: [], audit: [] }) },
  { method: 'GET', path: /^\/admin\/care\/visits\/([^/]+)\/(review|details)$/, handle: (match) => ({ visit: visits.find((row) => row.id === match[1]) ?? visits[0], events: [], notes: [], flags: [], photos: [], annotations: [], audit: [] }) },
  { method: 'GET', path: /^\/admin\/care\/visits\/([^/]+)\/photos$/, handle: () => list(photos) },
  { method: 'POST', path: /^\/admin\/care\/visits(?:\/([^/]+)\/(?:annotate|cancel))?$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/admin\/care\/flags\/([^/]+)\/resolve$/, handle: () => accepted() },
  { method: 'POST', path: /^\/admin\/care\/alerts\/([^/]+)\/(acknowledge|resolve)$/, handle: () => accepted() },
  { method: 'POST', path: /^\/admin\/care\/timesheets\/([^/]+)\/(approve|send-back|adjust)$/, handle: () => accepted() },
  { method: 'GET', path: /^\/admin\/care\/timesheets\/([^/]+)\/export$/, handle: () => ({ id: 'DEMO-TIMESHEET-001', status: 'ready', practice: true }) },
  { method: 'GET', path: /^\/admin\/care\/settings$/, handle: () => list(settings) },
  { method: 'PUT', path: /^\/admin\/care\/settings\/([^/]+)$/, handle: (match, body) => {
    const setting = settings.find((item) => item.id === match[1]);
    if (!setting) return new Response('Demo setting not found', { status: 404 });
    const update = body && typeof body === 'object' ? body as { value?: unknown } : {};
    if (!Object.prototype.hasOwnProperty.call(update, 'value')) return new Response('A setting value is required', { status: 400 });
    setting.value = update.value;
    if (match[1] === 'sms.monthly_cap') demoSmsSettings.monthly_cap = Number(update.value);
    if (match[1] === 'sms.test_number') demoSmsSettings.test_number = String(update.value ?? '');
    return { ...setting };
  } },
  { method: 'GET', path: /^\/admin\/care\/readiness$/, handle: () => ({ checks: [{ id: 'retention.photos_months', label: 'Keep visit photos for', status: 'todo', details: 'Practice retention period. No deletion job runs in the demo.' }], items: [{ id: 'retention.photos_months', label: 'Keep visit photos for', status: 'todo', detail: 'Practice setting only. No deletion job runs in the demo.' }] }) },
  { method: 'GET', path: /^\/admin\/care\/data-requests$/, handle: () => list([{ id: 'DEMO-DATA-REQUEST-001', reference: 'DEMO-DATA-REQUEST-001', request_type: 'access', status: 'pending_review', created_at: day(-1), subject: clients[0].display_name }]) },
  { method: 'GET', path: /^\/admin\/care\/sms\/settings$/, handle: () => ({ ...demoSmsSettings }) },
  { method: 'GET', path: /^\/admin\/care\/sms\/balance$/, handle: () => ({ balance: null, status: 'not_connected', practice: true }) },
  { method: 'GET', path: /^\/admin\/agreements$/, handle: () => list(agreements) },
  { method: 'GET', path: /^\/admin\/agreements\/([^/]+)$/, handle: (match) => agreements.find((row) => row.id === match[1]) ?? agreements[0] },
  { method: 'POST', path: /^\/admin\/agreements(?:\/([^/]+)\/(send|void|amend|countersign|assistance\/ready))?$/, handle: (_match, body) => accepted(body) },
  { method: 'PATCH', path: /^\/admin\/agreements\/([^/]+)$/, handle: (_match, body) => accepted(body) },
  { method: 'DELETE', path: /^\/admin\/agreements(?:\/([^/]+)|\/practice)$/, handle: () => ({ deleted: 1, practice: true }) },
  { method: 'GET', path: /^\/admin\/billing\/(invoices|payments)$/, handle: (match) => list(match[1] === 'invoices' ? invoices : receipts) },
  { method: 'GET', path: /^\/admin\/billing\/invoices\/([^/]+)$/, handle: (match) => invoices.find((row) => row.id === match[1]) ?? invoices[0] },
  { method: 'POST', path: /^\/admin\/billing\/(invoices|invoices\/[^/]+\/(?:payments|void|issue)|payments\/[^/]+\/void)$/, handle: (_match, body) => accepted(body) },
  { method: 'PATCH', path: /^\/admin\/billing\/invoices\/([^/]+)$/, handle: (_match, body) => accepted(body) },
  { method: 'DELETE', path: /^\/admin\/billing\/invoices\/([^/]+)$/, handle: () => ({ deleted: 1, practice: true }) },
  { method: 'GET', path: /^\/admin\/users$/, handle: () => ({ items: adminUsers, total: adminUsers.length, page: 1, page_size: 100 }) },
  { method: 'GET', path: /^\/admin\/scopes$/, handle: () => [{ id: 'clients:read', group: 'Care', label: 'Read client records.' }, { id: 'users:write', group: 'Accounts', label: 'Manage user accounts.' }, { id: 'system:manage', group: 'System', label: 'Manage system-level settings.' }] },
  { method: 'GET', path: /^\/admin\/scope-presets$/, handle: () => ({ administrator: ['dashboard:view', 'clients:read', 'users:read'], read_only: ['dashboard:view', 'clients:read'] }) },
  { method: 'POST', path: /^\/admin\/users(?:\/([^/]+)\/(?:reset-password|sign-out))?$/, handle: (_match, body) => accepted(body) },
  { method: 'PATCH', path: /^\/admin\/users\/([^/]+)$/, handle: (_match, body) => accepted(body) },
  { method: 'DELETE', path: /^\/admin\/users\/([^/]+)$/, handle: () => ({ deleted: true, practice: true }) },
  { method: 'GET', path: /^\/admin\/reports\/summary$/, handle: () => ({ enquiries_this_month: 2, reached_assessment_percent: 75, average_first_reply_minutes: 24, applications_count: 1 }) },
  { method: 'GET', path: /^\/admin\/activity$/, handle: () => ({ items: activity, total: activity.length, page_size: 25 }) },
  { method: 'GET', path: /^\/admin\/jobs$/, handle: () => list(jobs) },
  { method: 'GET', path: /^\/admin\/applications$/, handle: () => list([demoApplication]) },
  { method: 'GET', path: /^\/admin\/enquiries$/, handle: () => list(demoEnquiries) },
  { method: 'GET', path: /^\/admin\/enquiries\/([^/]+)$/, handle: (match) => demoEnquiries.find((row) => row.id === match[1]) ?? demoEnquiry },
  { method: 'PATCH', path: /^\/admin\/enquiries\/([^/]+)$/, handle: (match, body) => {
    const enquiry = demoEnquiries.find((row) => row.id === match[1]);
    if (!enquiry) return accepted({ status: 'not_found', practice: true });
    const update = body as { status?: typeof demoEnquiry.status; assigned_to?: string | null; reason?: string | null } | undefined;
    if (update?.status) enquiry.status = update.status;
    if (update && Object.prototype.hasOwnProperty.call(update, 'assigned_to')) enquiry.assigned_to = update.assigned_to ?? null;
    if (update && Object.prototype.hasOwnProperty.call(update, 'reason')) enquiry.not_proceeding_reason = update.reason ?? null;
    return { ...enquiry };
  } },
  { method: 'POST', path: /^\/admin\/enquiries\/([^/]+)\/notes$/, handle: (match, body) => {
    const enquiry = demoEnquiries.find((row) => row.id === match[1]);
    const note = String((body as { text?: string } | undefined)?.text ?? '').trim();
    if (enquiry && note) enquiry.events.push({ at: new Date().toISOString(), data: {}, kind: 'note', text: `Demo note: ${note}`, user_id: 'DEMO-USER-001' });
    return enquiry ? { ...enquiry } : accepted({ status: 'not_found', practice: true });
  } },
  { method: 'GET', path: /^\/admin\/(enquiries|feedback|services|team|faqs|testimonials|areas|pricing|articles|pages|settings|settings\/text\/registry)$/, handle: (match) => list(baseRows.map((row) => ({ ...row, section: match[1] }))) },
  { method: 'GET', path: /^\/admin\/app-releases\/builds\/versions$/, handle: () => demoBuildVersions },
  { method: 'GET', path: /^\/admin\/app-releases\/builds$/, handle: () => ({ repo: 'demo/nest', items: [...demoBuildRuns] }) },
  { method: 'POST', path: /^\/admin\/app-releases\/builds\/batch$/, handle: (_match, body) => {
    const requested = (body as { items?: Array<{ target?: string; version?: string }> } | undefined)?.items ?? [];
    const items = requested.map((item) => {
      const target = String(item.target ?? 'admin-web') as 'nurse-apk' | 'admin-apk' | 'nurse-web' | 'admin-web';
      const version = String(item.version ?? '0.0.0-demo');
      const tag = `demo-${target}-${version}`;
      const id = Math.max(0, ...demoBuildRuns.map((run) => run.id)) + 1;
      demoBuildRuns.unshift({ id, run_number: id, tag, name: `Practice build ${target}`, state: 'queued', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), url: null });
      return { target, tag, version, ok: true, error: null };
    });
    return { items };
  } },
  { method: 'GET', path: /^\/admin\/app-releases\/preflight$/, handle: () => ({ ready: true, checks: [{ id: 'DEMO-RELEASE-001', status: 'ready', label: 'Demo preflight' }] }) },
  { method: 'GET', path: /^\/admin\/care\/ops\/backup\/health$/, handle: () => ({
    generated_at: new Date().toISOString(),
    internal: {
      ready: true,
      checks: [{ key: 'config', label: 'Fictional backup settings', status: 'ready', detail: 'Practice data only.' }],
      last_backups: { primary: { finished_at: day(-1), age_seconds: 86400, fresh: true, source: 'demo', documents: 12 }, care: null },
      schedule: { enabled: true, hour: 1, minute: 30, timezone: 'Africa/Kampala' },
    },
    github: {
      configured: false, repository: 'demo/nest', status: 'not_configured', detail: 'Practice data only. GitHub is not contacted.',
      workflow: { status: 'not_configured', name: 'backup.yml' },
      secrets: { status: 'ready', detail: 'Practice data only.', required: [], optional: [], missing: [], optional_missing: [] },
      variables: { status: 'ready', detail: 'Practice data only.', optional: [], present: [] },
      runs: [], runs_status: 'ready',
    },
  }) },
  { method: 'GET', path: /^\/admin\/care\/ops\/backup\/drill$/, handle: () => ({ running: false, results: { primary: { status: 'passed', reason: 'Fictional practice restore check.', ran_at: day(-1), backup_finished_at: day(-2), documents: 12, restored_checked: 3, live_checked: 3 }, care: { status: 'passed', reason: 'Fictional practice restore check.', ran_at: day(-1), backup_finished_at: day(-2), documents: 8, restored_checked: 2, live_checked: 2 } } }) },
  { method: 'POST', path: /^\/admin\/care\/ops\/backup\/(internal\/run|github\/run|drill\/run)$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/admin\/care\/ops\/backup\/drill$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/security\/auto-sso$/, handle: () => ({ master_enabled: autoSsoMasterEnabled, items: autoSsoUsers, total: autoSsoUsers.length, page: 1, page_size: 50 }) },
  { method: 'PATCH', path: /^\/admin\/security\/auto-sso\/master$/, handle: (_match, body) => { autoSsoMasterEnabled = Boolean((body as { enabled?: unknown } | undefined)?.enabled); return accepted({ master_enabled: autoSsoMasterEnabled }); } },
  { method: 'PATCH', path: /^\/admin\/security\/auto-sso\/users\/([^/]+)$/, handle: (match, body) => { const person = autoSsoUsers.find((item) => item.id === match[1]); if (person) { person.auto_sso_allowed = Boolean((body as { enabled?: unknown } | undefined)?.enabled); person.effective_enabled = autoSsoMasterEnabled && person.active && person.auto_sso_allowed && person.auto_sso_enabled; } return accepted(person ?? null); } },
  { method: 'PUT', path: /^\/admin\/security\/auto-sso(?:\/master)?$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/mail\/(unread|mailboxes|shared|settings|usage|contacts|admin\/mailboxes|admin\/client-policy|admin\/client-traffic|push\/key|totp\/status)$/, handle: (match) => {
    const key = match[1];
    if (key === 'unread') return { unread: 1 };
    if (key === 'mailboxes') return list(mailboxes);
    if (key === 'shared') return { items: mailboxes, assignable_users: adminUsers };
    if (key === 'settings') return { items: mailSettings };
    if (key === 'usage') return { today: 0, month: 0, queue: { queued: 0, deferred: 0, failed: 0 }, top_mailboxes: [] };
    if (key === 'contacts') return { items: [{ id: 'DEMO-CONTACT-001', name: 'Demo Mail Contact', email: 'contact@example.invalid' }] };
    // Practice has no real authenticator, so the screens behind it stay open.
    if (key === 'totp/status') return { enabled: true, verified: true };
    if (key === 'admin/client-policy') return { legacy_min_interval_seconds: 600, min_build: 0, block_unversioned: false, blocked_user_ids: [] };
    if (key === 'admin/client-traffic') return { items: [], total: 0 };
    if (key === 'push/key') return { enabled: false, public_key: null };
    if (key === 'admin/mailboxes') return list(mailboxes);
    return { items: [], values: {}, usage: { sent: 0, received: 0 } };
  } },
  { method: 'GET', path: /^\/mail\/messages$/, handle: () => list(messages) },
  { method: 'GET', path: /^\/mail\/messages\/([^/]+)(?:\/(original|attachments))?$/, handle: (match) => match[2] === 'original' ? ({ download_url: null, practice: true }) : match[2] === 'attachments' ? list([]) : messages.find((message) => message.id === match[1]) ?? messages[0] },
  { method: 'GET', path: /^\/mail\/(drafts|diagnostics\/inbound\/trace|diagnostics\/run|settings\/test-send\/trace|backfill\/preview|maintenance\/reprocess\/preview|attachments\/[^/]+\/download)$/, handle: () => ({ items: [], ready: true, status: 'ready', trace: [] }) },
  { method: 'POST', path: /^\/mail\/(drafts|settings\/test-send|settings\/test-send\/trace|diagnostics\/run|backfill\/run|maintenance\/reprocess\/run|shared|totp\/(enroll|confirm|verify|reset)|push\/(subscribe|unsubscribe))$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/mail\/messages\/([^/]+)\/(retry-delivery|report-spam)$/, handle: () => accepted() },
  { method: 'PATCH', path: /^\/mail\/settings$/, handle: (_match, body) => {
    const values = (body as { values?: Record<string, unknown> } | undefined)?.values ?? {};
    for (const setting of mailSettings) {
      if (Object.prototype.hasOwnProperty.call(values, setting.key)) setting.value = values[setting.key];
    }
    return accepted({ values });
  } },
  { method: 'PATCH', path: /^\/mail\/(messages\/[^/]+|drafts\/[^/]+)$/, handle: (_match, body) => accepted(body) },
  { method: 'PUT', path: /^\/mail\/shared\/([^/]+)\/members\/([^/]+)$/, handle: (match, body) => {
    const mailbox = mailboxes.find((item) => item.id === match[1]);
    const person = adminUsers.find((item) => item.id === match[2]);
    if (!mailbox || !person) return accepted({ status: 'not_found', practice: true });
    const role = String((body as { role?: string } | undefined)?.role ?? 'read_only');
    const existing = mailbox.members.find((member) => member.user_id === person.id);
    if (existing) existing.role = role;
    else mailbox.members.push({ user_id: person.id, role, name: person.name, email: person.email, is_active: person.is_active, missing: false });
    return accepted({ mailbox, member: mailbox.members.find((member) => member.user_id === person.id) });
  } },
  { method: 'PUT', path: /^\/mail\/(admin\/client-policy|settings)$/, handle: (_match, body) => accepted(body) },
  { method: 'DELETE', path: /^\/mail\/shared\/([^/]+)\/members\/([^/]+)$/, handle: (match) => {
    const mailbox = mailboxes.find((item) => item.id === match[1]);
    if (mailbox) {
      const index = mailbox.members.findIndex((member) => member.user_id === match[2]);
      if (index >= 0) mailbox.members.splice(index, 1);
    }
    return { deleted: true, practice: true };
  } },
  { method: 'DELETE', path: /^\/mail\/drafts\/[^/]+$/, handle: () => ({ deleted: true, practice: true }) },
  { method: 'GET', path: /^\/admin\/app-releases$/, handle: () => list([{ id: 'DEMO-RELEASE-001', platform: 'web', version: '0.0.0-demo', status: 'preview', created_at: day(-1) }]) },
  { method: 'GET', path: /^\/admin\/care\/clients\/([^/]+)$/, handle: (match) => clients.find((row) => row.id === match[1]) ?? clients[0] },
  { method: 'GET', path: /^\/admin\/care\/places\/([^/]+)$/, handle: () => ({ id: 'DEMO-PLACE-001', label: 'Demo Home One', address_text: 'Demo location only', client_id: clients[0].id, status: 'active' }) },
  { method: 'GET', path: /^\/admin\/care\/nurses\/([^/]+)\/details$/, handle: (match) => nurseDetails[match[1]!] ?? new Response(JSON.stringify({ detail: 'Demo nurse not found.' }), { status: 404, headers: { 'Content-Type': 'application/json; charset=utf-8' } }) },
  { method: 'PATCH', path: /^\/admin\/care\/nurses\/([^/]+)\/adhoc-override$/, handle: (match, body) => {
    const details = nurseDetails[match[1]!];
    if (!details) return accepted({ status: 'not_found', practice: true });
    const enabled = (body as { enabled?: boolean | null } | undefined)?.enabled;
    details.profile.adhoc_override = enabled ?? null;
    return { ...details };
  } },
  { method: 'GET', path: /^\/admin\/care\/nurses\/(supervisor-options|direct|from-user)$/, handle: (match) => match[1] === 'supervisor-options' ? list([{ id: 'DEMO-USER-001', name: 'Demo Supervisor' }]) : list(nurses) },
  { method: 'GET', path: /^\/admin\/care\/nurses\/([^/]+)$/, handle: (match) => nurses.find((row) => row.id === match[1]) ?? nurses[0] },
  { method: 'POST', path: /^\/admin\/care\/nurses(?:\/(direct|from-user|repair-profiles))?$/, handle: (_match, body) => accepted(body) },
  { method: 'PATCH', path: /^\/admin\/care\/nurses\/([^/]+)\/supervisor$/, handle: (match, body) => {
    const details = nurseDetails[match[1]!];
    if (!details) return accepted({ status: 'not_found', practice: true });
    details.profile.supervisor_id = (body as { supervisor_id?: string | null } | undefined)?.supervisor_id ?? null;
    return { ...details };
  } },
  { method: 'PATCH', path: /^\/admin\/care\/nurses\/([^/]+)$/, handle: (match, body) => {
    const details = nurseDetails[match[1]!];
    if (!details) return accepted({ status: 'not_found', practice: true });
    const update = body as { active?: boolean; staff_number?: string } | undefined;
    if (typeof update?.active === 'boolean') details.profile.active = update.active;
    if (typeof update?.staff_number === 'string') details.profile.staff_number = update.staff_number;
    return { ...details };
  } },
  { method: 'POST', path: /^\/admin\/care\/nurses\/([^/]+)\/(invite|password|revoke-device)$/, handle: (match, body) => {
    const details = nurseDetails[match[1]!];
    if (!details) return accepted({ status: 'not_found', practice: true });
    if (match[2] === 'revoke-device') {
      const deviceId = (body as { device_id?: string } | undefined)?.device_id;
      const device = details.devices.find((item) => item.device_id === deviceId);
      if (device) device.revoked_at = new Date().toISOString();
    }
    return accepted(body);
  } },
  { method: 'POST', path: /^\/admin\/care\/nurses\/([^/]+)\/unmc\/verify$/, handle: () => accepted() },
  { method: 'GET', path: /^\/admin\/care\/care-forms$/, handle: () => list([{ id: 'DEMO-FORM-001', client_name: clients[0].display_name, status: 'submitted', form_name: 'Demo care review' }]) },
  { method: 'GET', path: /^\/admin\/care\/care-forms\/copy-log$/, handle: () => list([{ id: 'DEMO-COPY-001', status: 'recorded', created_at: day(-1) }]) },
  { method: 'GET', path: /^\/admin\/care\/data-requests\/clients\/([^/]+)\/export$/, handle: (match) => ({ id: `DEMO-EXPORT-${match[1]}`, reference: 'DEMO-EXPORT-001', practice: true, fields: ['profile', 'visits', 'documents'], status: 'prepared' }) },
  { method: 'GET', path: /^\/admin\/care\/switch-app$/, handle: () => ({ allowed: false, url: null, practice: true }) },
  { method: 'GET', path: /^\/admin\/agreements\/(diagnostics\/delivery-targets|template\/drafts)$/, handle: (match) => match[1]!.startsWith('diagnostics') ? list([{ id: 'DEMO-DELIVERY-TARGET-001', label: 'Demo recipient', status: 'ready' }]) : list([{ id: 'DEMO-TEMPLATE-001', name: 'Demo agreement template', status: 'draft' }]) },
  { method: 'POST', path: /^\/admin\/agreements\/template\/seed$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/billing\/agreement-options$/, handle: () => list(agreements) },
  { method: 'GET', path: /^\/admin\/billing\/payments\/([^/]+)\/pdf$/, handle: () => new Response('DEMO RECEIPT - fictional practice document', { headers: { 'Content-Type': 'text/plain' } }) },
  { method: 'POST', path: /^\/admin\/billing\/payments\/([^/]+)\/delete$/, handle: () => accepted() },
  { method: 'GET', path: /^\/admin\/content-transfer\/sections$/, handle: () => ({ sections: ['pages', 'services', 'faqs', 'articles'], practice: true }) },
  { method: 'POST', path: /^\/admin\/content-transfer\/(validate|import-stream)$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/jobs\/([^/]+)$/, handle: (match) => jobs.find((job) => job.id === match[1]) ?? new Response('Demo job not found', { status: 404 }) },
  { method: 'PATCH', path: /^\/admin\/jobs\/([^/]+)$/, handle: (match, body) => {
    const job = jobs.find((item) => item.id === match[1]);
    if (!job) return new Response('Demo job not found', { status: 404 });
    const update = (body ?? {}) as Partial<JobAdmin>;
    Object.assign(job, update, { updated_at: new Date().toISOString() });
    return { ...job };
  } },
  { method: 'POST', path: /^\/admin\/jobs\/([^/]+)\/(publish|close)$/, handle: (match) => {
    const job = jobs.find((item) => item.id === match[1]);
    if (!job) return new Response('Demo job not found', { status: 404 });
    if (match[2] === 'publish') job.published = true;
    else { job.published = false; job.closed_at = new Date().toISOString(); }
    job.updated_at = new Date().toISOString();
    return { ...job };
  } },
  { method: 'GET', path: /^\/admin\/(enquiries|feedback|services|careers)\/([^/]+)$/, handle: (match) => ({ id: `DEMO-${match[1]!.toUpperCase()}-001`, title: 'Demo record detail', name: 'Demo record detail', status: 'open', body: 'Fictional practice record.' }) },
  { method: 'GET', path: /^\/admin\/feedback\/standard-questions$/, handle: () => list(baseRows.map((row) => ({ ...row, question: row.title }))) },
  { method: 'POST', path: /^\/admin\/(enquiries|feedback|careers)\/([^/]+)\/(close|publish)$/, handle: () => accepted() },
  { method: 'GET', path: /^\/admin\/media$/, handle: () => list([{ id: 'DEMO-MEDIA-001', name: 'Demo image metadata', mime_type: 'image/jpeg', status: 'available' }]) },
  { method: 'POST', path: /^\/admin\/media$/, handle: (_match, body) => accepted(body) },
  { method: 'PATCH', path: /^\/admin\/care\/sms\/settings$/, handle: (_match, body) => { const update = (body && typeof body === 'object' ? body : {}) as Partial<typeof demoSmsSettings>; Object.assign(demoSmsSettings, update); return { ...demoSmsSettings }; } },
  { method: 'PATCH', path: /^\/admin\/settings\/sms$/, handle: (_match, body) => { const update = (body && typeof body === 'object' ? body : {}) as Partial<typeof demoSmsSettings>; Object.assign(demoSmsSettings, update); return accepted({ ...demoSmsSettings }); } },
  { method: 'PATCH', path: /^\/admin\/settings\/(?!sms$)[^/]+$/, handle: () => siteSettings.map((entry) => ({ ...entry })) },
  { method: 'GET', path: /^\/admin\/reports\/export$/, handle: () => new Response('DEMO REPORT - fictional practice data', { headers: { 'Content-Type': 'text/csv' } }) },
  { method: 'GET', path: /^\/admin\/settings\/(sms|system|text|theme)$/, handle: (match) => ({ items: baseRows, settings: { area: match[1], practice: true } }) },
  { method: 'POST', path: /^\/admin\/settings\/(theme\/reset|sms)$/, handle: (_match, body) => accepted(body) },
  { method: 'PUT', path: /^\/admin\/settings\/(sms|system|text|theme)$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/test-accounts$/, handle: () => list([{ id: 'DEMO-TEST-ACCOUNT-001', label: 'Demo test client', enabled: false }]) },
  { method: 'GET', path: /^\/admin\/test-accounts\/client\/days$/, handle: () => ({ days: [] }) },
  { method: 'POST', path: /^\/admin\/test-accounts\/client\/(enable|days)$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/applications\/([^/]+)\/message$/, handle: (match) => match[1] === demoApplication.id ? ({ subject: 'Demo recruitment update', message: 'Fictional message preview. Do not send to a real applicant.', sms: 'Fictional practice message only.' }) : new Response('Demo application not found', { status: 404 }) },
  { method: 'GET', path: /^\/admin\/applications\/([^/]+)$/, handle: (match) => match[1] === demoApplication.id ? { ...demoApplication } : new Response('Demo application not found', { status: 404 }) },
  { method: 'PATCH', path: /^\/admin\/applications\/([^/]+)$/, handle: (match, body) => {
    if (match[1] !== demoApplication.id) return new Response('Demo application not found', { status: 404 });
    const update = (body ?? {}) as Partial<ApplicationDetail>;
    Object.assign(demoApplication, update);
    demoApplication.events.push({ at: new Date().toISOString(), text: `Practice decision saved: ${demoApplication.stage}.`, user_name: 'Demo Administrator' });
    return { ...demoApplication };
  } },
  { method: 'POST', path: /^\/admin\/applications\/([^/]+)\/notes$/, handle: (match, body) => {
    if (match[1] !== demoApplication.id) return new Response('Demo application not found', { status: 404 });
    const note = String((body as { text?: string } | undefined)?.text ?? '').trim();
    if (note) demoApplication.events.push({ at: new Date().toISOString(), text: `Practice note: ${note}`, user_name: 'Demo Administrator' });
    return { ...demoApplication };
  } },
  { method: 'GET', path: /^\/mail\/diagnostics\/inbound$/, handle: () => ({ status: 'ready', items: [], practice: true }) },
  { method: 'GET', path: /^\/mail\/drafts\/([^/]+)$/, handle: () => ({ id: 'DEMO-DRAFT-001', subject: 'Demo reply', body_text: 'Fictional draft content.', recipients: [] }) },
  { method: 'POST', path: /^\/mail\/drafts\/([^/]+)\/send$/, handle: () => accepted() },
  { method: 'POST', path: /^\/mail\/drafts\/([^/]+)\/attachments\/([^/]+)$/, handle: () => accepted() },
  { method: 'POST', path: /^\/mail\/attachments\/presign$/, handle: () => ({ upload_url: '', attachment_id: 'DEMO-ATTACHMENT-001', practice: true }) },
  { method: 'GET', path: /^\/mail\/attachments\/([^/]+)\/download$/, handle: () => new Response('Demo attachment', { headers: { 'Content-Type': 'text/plain' } }) },
  { method: 'DELETE', path: /^\/mail\/settings\/mail\.provider\/reset$/, handle: () => accepted() },
  { method: 'POST', path: /^\/mail\/totp\/reset$/, handle: () => accepted() },
  { method: 'GET', path: /^\/auth\/devices$/, handle: () => [{ id: 'DEMO-DEVICE-1', label: 'Practice browser', last_seen_at: new Date().toISOString(), current: true }] },
  { method: 'GET', path: /^\/auth\/auto-sso$/, handle: () => ({ master_enabled: false, user_enabled: false, admin_allowed: false, effective_enabled: false }) },
  { method: 'GET', path: /^\/ok$/, handle: () => ({ ok: true, practice: true }) },
  { method: 'GET', path: /^\/admin\/care\/audit$/, handle: () => ({ items: activity, total: activity.length }) },
  { method: 'PATCH', path: /^\/admin\/care\/(clients|places|nurses|visits|flags|alerts|timesheets)\/([^/]+)$/, handle: (_match, body) => accepted(body) },
  { method: 'DELETE', path: /^\/admin\/care\/(clients|places|nurses|visits|flags|alerts|timesheets)\/([^/]+)$/, handle: () => ({ deleted: true, practice: true }) },
  { method: 'GET', path: /^\/admin\/care\/devices$/, handle: () => list([]) },
  { method: 'POST', path: /^\/admin\/care\/devices$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/agreements\/template\/(current|drafts|\d+)$/, handle: () => ({ id: 'DEMO-TEMPLATE-001', version: 1, name: 'Demo agreement template', status: 'draft', sections: [], practice: true }) },
  { method: 'GET', path: /^\/admin\/agreements\/message-templates\/([^/]+)\/([^/]+)(?:\/preview)?$/, handle: () => ({ subject: 'Demo agreement message', body: 'Fictional message content for practice.', enabled: false, practice: true }) },
  { method: 'GET', path: /^\/admin\/agreements\/diagnostics\/([^/]+)$/, handle: () => ({ status: 'ready', items: [], practice: true }) },
  { method: 'POST', path: /^\/admin\/agreements\/diagnostics\/(?:delivery-test\/([^/]+)|([^/]+))$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/agreements\/([^/]+)\/(preview-data|review-pdf|sealed-pdf|link|countersign\/passkey-options)$/, handle: () => ({ id: 'DEMO-AGREEMENT-001', status: 'draft', url: null, practice: true, data: {} }) },
  { method: 'POST', path: /^\/admin\/agreements\/([^/]+)\/(?:link\/revoke|resend|reissue-link|countersign|amend|assistance\/ready)$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/admin\/agreements\/template\/[^/]+\/publish$/, handle: (_match, body) => accepted(body) },
  { method: 'PUT', path: /^\/admin\/agreements\/message-templates\/([^/]+)\/([^/]+)(?:\/reset)?$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/admin\/agreements\/message-templates\/([^/]+)\/([^/]+)\/(?:preview|test-send|reset)$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/admin\/app-releases$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/care\/photos\/([^/]+)\/hide$/, handle: () => ({ allowed: true, practice: true }) },
  { method: 'POST', path: /^\/admin\/care\/photos\/([^/]+)\/hide$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/admin\/care\/sos\/([^/]+)\/follow\/(start|stop)$/, handle: () => accepted({ active: false, practice: true }) },
  { method: 'GET', path: /^\/admin\/care\/data-requests\/clients\/([^/]+)\/anonymise$/, handle: () => ({ allowed: false, practice: true }) },
  { method: 'POST', path: /^\/admin\/care\/data-requests\/clients\/([^/]+)\/anonymise$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/content-transfer\/(export|sample)$/, handle: () => ({ items: [], sections: [], practice: true }) },
  { method: 'GET', path: /^\/admin\/content-transfer\/export\?sections=.*$/, handle: () => ({ items: [], sections: [], practice: true }) },
  { method: 'GET', path: /^\/admin\/feedback\/([^/]+)\/(invites|responses|summary|export\.csv|sample\.pdf)$/, handle: () => ({ items: [], summary: {}, status: 'ready', practice: true }) },
  { method: 'POST', path: /^\/admin\/feedback\/([^/]+)\/invites$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/push\/diagnostics$/, handle: () => ({ enabled: false, status: 'not_configured', practice: true }) },
  { method: 'GET', path: /^\/admin\/settings\/text\/registry$/, handle: () => ({ items: baseRows, practice: true }) },
  { method: 'GET', path: /^\/admin\/security\/auto-sso\/users\/([^/]+)$/, handle: () => ({ enabled: false, practice: true }) },
  { method: 'PUT', path: /^\/admin\/security\/auto-sso\/users\/([^/]+)$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/test-accounts\/client$/, handle: () => ({ enabled: false, days: [], practice: true }) },
  { method: 'GET', path: /^\/mail\/clients$/, handle: () => list([{ id: 'DEMO-MAIL-CLIENT-001', name: 'Demo Mail Client', email: 'client@example.invalid' }]) },
  { method: 'GET', path: /^\/mail\/mailboxes\/([^/]+)\/messages$/, handle: () => list(messages) },
  { method: 'GET', path: /^\/mail\/admin\/mailboxes\/([^/]+)\/preview$/, handle: () => ({ items: messages, practice: true }) },
  { method: 'POST', path: /^\/mail\/admin\/mailboxes\/([^/]+)$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/mail\/shared\/([^/]+)\/close$/, handle: () => accepted() },
  { method: 'PUT', path: /^\/mail\/settings\/([^/]+)\/reset$/, handle: () => accepted() },
  { method: 'DELETE', path: /^\/mail\/settings\/([^/]+)\/reset$/, handle: () => accepted() },
  { method: 'POST', path: /^\/mail\/diagnostics\/(inbound|loopback)$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/mail\/diagnostics\/inbound\/trace$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/mail\/settings\/([^/]+)\/reset$/, handle: () => accepted() },
  { method: 'POST', path: /^\/mail\/attachments\/([^/]+)\/confirm$/, handle: () => accepted() },
  { method: 'DELETE', path: /^\/mail\/drafts\/([^/]+)\/attachments\/([^/]+)$/, handle: () => ({ deleted: true, practice: true }) },
  { method: 'PATCH', path: /^\/mail\/admin\/mailboxes\/([^/]+)$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/admin\/billing\/(?:invoices\/([^/]+)\/(?:email|reissue)|payments\/([^/]+)\/email)$/, handle: (_match, body) => accepted(body) },
  { method: 'POST', path: /^\/admin\/billing\/payments\/([^/]+)\/void$/, handle: (_match, body) => accepted(body) },
  { method: 'GET', path: /^\/admin\/care\/care-forms\/([^/]+)\/pdf$/, handle: () => new Response('DEMO CARE FORM - fictional practice document', { headers: { 'Content-Type': 'text/plain' } }) },
  { method: 'GET', path: /^\/app-bundles\/(nurse|admin)\/(apk|latest|version)$/, handle: () => ({ available: false, url: null, version: '0.0.0-demo', practice: true }) },
  { method: 'POST', path: /^\/auth\/(logout|native\/logout|refresh|native\/refresh)$/, handle: () => ({ ok: true, practice: true }) },
  { method: 'POST', path: /^\/auth\/(handoff|handoff\/redeem)$/, handle: () => ({ allowed: false, status: 'disabled_in_practice', practice: true }) },
];

export const adminDemoFetch = createDemoFetch(routes, (message) => {
  const target = window as Window & { __nestDemoIssues?: string[] };
  target.__nestDemoIssues ??= [];
  target.__nestDemoIssues.push(message);
});
