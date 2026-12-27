import { createDemoFetch, type DemoRoute } from '../../../shared/guide/fakeServer';
import type { CachedClient, CachedHistoryVisit, CachedVisit } from '../offline/db';
import type { DocRow } from '../features/careforms/store';

const afterMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const beforeMinutes = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const clients: CachedClient[] = [
  { id: 'DEMO-CLIENT-001', display_name: 'Demo Asha Patient', photo_allowed: false },
  { id: 'DEMO-CLIENT-002', display_name: 'Demo Daniel Patient', photo_allowed: false },
];
const visits: CachedVisit[] = [
  { id: 'DEMO-VISIT-001', client_id: clients[0].id, client_display_name: clients[0].display_name, place_address_text: 'Demo home location', lat: null, lng: null, scheduled_start: afterMinutes(30), scheduled_end: afterMinutes(90), status: 'scheduled', instructions: 'Demo visit instructions. Confirm the care plan with the client.', adhoc: false, updatedAt: new Date().toISOString(), photo_rules: { allowed: false, required_mode: 'none' } },
  { id: 'DEMO-VISIT-002', client_id: clients[1].id, client_display_name: clients[1].display_name, place_address_text: 'Demo home location', lat: null, lng: null, scheduled_start: afterMinutes(120), scheduled_end: afterMinutes(180), status: 'scheduled', instructions: 'Demo visit instructions. Review the visit notes before starting.', adhoc: false, updatedAt: new Date().toISOString(), photo_rules: { allowed: false, required_mode: 'none' } },
  { id: 'DEMO-VISIT-003', client_id: clients[0].id, client_display_name: clients[0].display_name, place_address_text: 'Demo home location', lat: null, lng: null, scheduled_start: beforeMinutes(25), scheduled_end: afterMinutes(35), status: 'in_progress', check_in_at: beforeMinutes(20), instructions: 'Demo active visit for guided practice.', adhoc: false, updatedAt: new Date().toISOString(), photo_rules: { allowed: false, required_mode: 'none' } },
  { id: 'DEMO-VISIT-004', client_id: clients[1].id, client_display_name: clients[1].display_name, place_address_text: 'Demo home location', lat: null, lng: null, scheduled_start: beforeMinutes(15), scheduled_end: afterMinutes(45), status: 'in_progress', check_in_at: beforeMinutes(12), instructions: 'Demo active visit with fictional photo permission enabled for the photo guidance step.', adhoc: false, updatedAt: new Date().toISOString(), photo_rules: { allowed: true, required_mode: 'none' } },
];
const history: CachedHistoryVisit[] = [
  { id: 'DEMO-HISTORY-001', client_display_name: clients[1].display_name, scheduled_start: beforeMinutes(1440), scheduled_end: beforeMinutes(1380), check_in_at: beforeMinutes(1435), check_out_at: beforeMinutes(1385), status: 'completed', verification_label: 'verified' },
];
const mailbox = { id: 'DEMO-MAILBOX-001', address: 'demo.nurse@example.invalid', display_name: 'Demo Nurse', unread_count: 1 };
const messages = [
  { mailbox_message_id: 'DEMO-MESSAGE-001', message_id: '<DEMO-MESSAGE-001@example.invalid>', from_address: 'demo.supervisor@example.invalid', from_name: 'Demo Supervisor', subject: 'Demo visit handover', body_text: 'This is a fictional handover message for practice. Review the visit list and confirm any follow-up with your supervisor in the live app.', snippet: 'This is a fictional handover message for practice.', origin: 'internal', received_at: beforeMinutes(40), is_read: false, is_starred: false },
];
const docRows: DocRow[] = [
  { id: 'DEMO-DOC-001', form_id: '03', client_id: clients[0].id, visit_id: null, status: 'draft', version: 1, signed_at: null, updated_at: new Date().toISOString(), data: { demo: true } },
  { id: 'DEMO-DOC-002', form_id: '01', client_id: clients[0].id, visit_id: null, status: 'signed', version: 1, signed_at: beforeMinutes(1440), updated_at: beforeMinutes(1440), data: { demo: true } },
];

function profile() {
  return {
    user_id: 'DEMO-NURSE-001', display_name: 'Demo Nurse', email: 'demo.nurse@example.invalid',
    staff_number: 'DEMO-001', supervisor_name: 'Demo Supervisor', supervisor_phone: '',
    consents_required: [],
    settings: { adhoc_allowed: true, photos_enabled: true, photo_max_mb: 5, photo_required: 'none', sos_enabled: true, live_follow_enabled: false, emergency_numbers: [], sos_hold_seconds: 2, sos_cancel_window_s: 5 },
  };
}

const autoSso = { master_enabled: false, user_enabled: false, admin_allowed: false, effective_enabled: false };
const timesheet = {
  id: 'DEMO-TIMESHEET-001', period_start: new Date().toISOString().slice(0, 10), period_end: new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10), period_kind: 'weekly', status: 'draft', completed_visits: 1, total_minutes: 55, issue_count: 0, issues: [], submitted_at: null, approved_at: null, sent_back_reason: null,
};

const routes: DemoRoute[] = [
  { method: 'GET', path: /^\/field\/me$/, handle: () => profile() },
  { method: 'GET', path: /^\/field\/app\/version$/, handle: () => ({ latest: null, min_supported: '0.0.0', has_releases: false }) },
  { method: 'GET', path: /^\/field\/app\/apk$/, handle: () => ({ url: '', sha256: null, version: '0.0.0' }) },
  { method: 'GET', path: /^\/auth\/app-access$/, handle: () => ({ nurse: { allowed: false, url: null }, admin: { allowed: false, url: null }, handoff_enabled: false, automatic_sso: { effective_enabled: false } }) },
  { method: 'GET', path: /^\/auth\/devices$/, handle: () => [{ id: 'DEMO-DEVICE-1', label: 'Practice phone', last_seen_at: new Date().toISOString(), current: true }] },
  { method: 'GET', path: /^\/auth\/auto-sso$/, handle: () => autoSso },
  { method: 'PATCH', path: /^\/auth\/auto-sso$/, handle: (_match, body) => ({ ...autoSso, user_enabled: Boolean((body as Record<string, unknown> | undefined)?.enabled) }) },
  { method: 'GET', path: /^\/field\/sync\/pull$/, handle: () => ({ items: visits.map(({ updatedAt, ...visit }) => ({ ...visit, updated_at: updatedAt })), cursor: 'DEMO-CURSOR', has_more: false }) },
  { method: 'POST', path: /^\/auth\/(logout|native\/logout)$/, handle: () => ({ status: 'revoked', practice: true }) },
  { method: 'POST', path: /^\/auth\/(handoff|handoff\/check|handoff\/redeem)$/, handle: () => ({ allowed: false, status: 'disabled_in_practice', practice: true }) },
  { method: 'GET', path: /^\/app-bundles\/(nurse|admin)\/(apk|latest|version)$/, handle: () => ({ update: false, latest: null, version: '0.0.0-demo', has_releases: false, url: '', sha256: null, practice: true }) },
  { method: 'GET', path: /^\/field\/visits\/([^/]+)\/photos$/, handle: () => ({ items: [] }) },
  { method: 'POST', path: /^\/field\/sos\/([^/]+)\/follow\/start$/, handle: () => ({ active: true, until: afterMinutes(30), interval_seconds: 30 }) },
  { method: 'POST', path: /^\/field\/sos\/([^/]+)\/safe$/, handle: () => ({ confirmed: true }) },
  { method: 'POST', path: /^\/field\/events$/, handle: (_match, body) => ({ status: 'accepted', practice: true, event: body ?? null }) },
  { method: 'POST', path: /^\/mail\/drafts\/DEMO-DRAFT-001\/attachments\/[^/]+$/, handle: () => ({ status: 'accepted', practice: true }) },
  { method: 'DELETE', path: /^\/mail\/drafts\/DEMO-DRAFT-001\/attachments\/[^/]+$/, handle: () => ({ status: 'deleted', practice: true }) },
  { method: 'GET', path: /^\/mail\/messages\/DEMO-MESSAGE-001\/original$/, handle: () => ({ download_url: '' }) },
  { method: 'GET', path: /^\/mail\/attachments\/[^/]+\/download$/, handle: () => ({ download_url: '' }) },
  { method: 'GET', path: /^\/mail\/mailboxes\/DEMO-MAILBOX-001\/messages$/, handle: () => ({ items: messages }) },
  { method: 'GET', path: /^\/mail\/contacts$/, handle: () => ({ items: [] }) },
  { method: 'GET', path: /^\/field\/history$/, handle: () => ({ items: history }) },
  { method: 'GET', path: /^\/field\/clients$/, handle: () => ({ items: clients }) },
  { method: 'GET', path: /^\/field\/timesheets$/, handle: () => ({ items: [timesheet] }) },
  { method: 'GET', path: /^\/field\/care-forms\/bootstrap$/, handle: () => ({ auto_email_copy: false, gates_enabled: false, clients: clients.map((client) => ({ id: client.id, display_name: client.display_name, patient_type: 'General' })), documents: docRows }) },
  { method: 'GET', path: /^\/field\/care-forms\/me\/registration$/, handle: () => ({ unmc_number: 'DEMO-REG-001', unmc_category: 'General', unmc_licence_expiry: null }) },
  { method: 'PATCH', path: /^\/field\/care-forms\/me\/registration$/, handle: (_match, body) => ({ ...(body as Record<string, unknown> ?? {}), status: 'self-declared' }) },
  { method: 'GET', path: /^\/field\/mail\/delivery-log$/, handle: () => ({ items: [{ id: 'DEMO-DELIVERY-001', recipient: 'demo.supervisor@example.invalid', subject: 'Demo visit handover', status: 'delivered', sent_at: beforeMinutes(40) }] }) },
  { method: 'GET', path: /^\/field\/inbox$/, handle: () => ({ items: [{ id: 'DEMO-INBOX-001', title: 'Demo notice', body: 'This is a fictional practice notice.', created_at: beforeMinutes(25) }] }) },
  { method: 'GET', path: /^\/field\/audit$/, handle: () => ({ items: [{ id: 'DEMO-AUDIT-001', at: beforeMinutes(60), action: 'demo.opened', message: 'Fictional practice audit item', source: 'demo' }] }) },
  { method: 'GET', path: /^\/mail\/mailboxes$/, handle: () => ({ items: [mailbox] }) },
  { method: 'GET', path: /^\/mail\/messages\/DEMO-MESSAGE-001$/, handle: () => ({ recipients: [{ kind: 'to', address: 'demo.nurse@example.invalid', name: 'Demo Nurse' }], attachments: [], body_text: messages[0].body_text, body_html: null, quoted_html: null, has_remote_images: false, can_download_original: false, delivery: null }) },
  { method: 'PATCH', path: /^\/mail\/messages\/DEMO-MESSAGE-001$/, handle: (_match, body) => { Object.assign(messages[0], body as Record<string, unknown> ?? {}); return { status: 'accepted' }; } },
  { method: 'POST', path: /^\/mail\/messages\/DEMO-MESSAGE-001\/report-spam$/, handle: () => ({ status: 'recorded' }) },
  { method: 'POST', path: /^\/mail\/messages\/DEMO-MESSAGE-001\/retry-delivery$/, handle: () => ({ status: 'queued' }) },
  { method: 'POST', path: /^\/mail\/drafts$/, handle: () => ({ id: 'DEMO-DRAFT-001', quoted_html: null }) },
  { method: 'PUT', path: /^\/mail\/drafts\/DEMO-DRAFT-001$/, handle: () => ({ status: 'saved' }) },
  { method: 'POST', path: /^\/mail\/drafts\/DEMO-DRAFT-001\/send$/, handle: () => ({ status: 'sent' }) },
  { method: 'DELETE', path: /^\/mail\/drafts\/DEMO-DRAFT-001$/, handle: () => ({ status: 'deleted' }) },
  { method: 'GET', path: /^\/mail\/totp\/status$/, handle: () => ({ enabled: false, required: false }) },
  { method: 'POST', path: /^\/mail\/totp\/enroll$/, handle: () => ({ secret: 'DEMO-SECRET', otpauth_url: 'otpauth://totp/Demo?secret=DEMO', recovery_codes: [] }) },
  { method: 'POST', path: /^\/mail\/totp\/(?:confirm|verify)$/, handle: () => ({ status: 'accepted', enabled: true }) },
  { method: 'POST', path: /^\/field\/consents$/, handle: () => ({ status: 'accepted' }) },
  { method: 'POST', path: /^\/field\/visits\/([^/]+)\/check-in$/, handle: (match) => { const visit = visits.find((item) => item.id === match[1]); if (visit) { visit.status = 'in_progress'; visit.check_in_at = new Date().toISOString(); } return { status: 'accepted' }; } },
  { method: 'POST', path: /^\/field\/visits\/([^/]+)\/check-out$/, handle: (match) => { const visit = visits.find((item) => item.id === match[1]); if (visit) { visit.status = 'completed'; visit.check_out_at = new Date().toISOString(); } return { status: 'accepted' }; } },
  { method: 'POST', path: /^\/field\/visits\/([^/]+)\/notes$/, handle: () => ({ status: 'accepted' }) },
  { method: 'POST', path: /^\/field\/visits\/([^/]+)\/track$/, handle: () => ({ status: 'accepted' }) },
  { method: 'POST', path: /^\/field\/visits\/adhoc$/, handle: (_match, body) => { const input = body as Record<string, unknown> | undefined; const id = `DEMO-VISIT-${String(visits.length + 1).padStart(3, '0')}`; const visit: CachedVisit = { id, client_id: String(input?.client_id ?? clients[0].id), client_display_name: clients.find((client) => client.id === input?.client_id)?.display_name ?? 'Demo Patient', place_address_text: 'Demo home location', scheduled_start: new Date().toISOString(), scheduled_end: new Date(Date.now() + 60 * 60_000).toISOString(), status: 'scheduled', instructions: 'Demo unscheduled visit', adhoc: true, updatedAt: new Date().toISOString() }; visits.push(visit); return { status: 'accepted', visit }; } },
  { method: 'POST', path: /^\/field\/care-forms\/submit$/, handle: () => ({ status: 'accepted' }) },
  { method: 'POST', path: /^\/field\/care-forms\/DEMO-DOC-\d+\/resend$/, handle: () => ({ copy: 'disabled' }) },
  { method: 'POST', path: /^\/field\/photos\/complete$/, handle: () => ({ status: 'accepted' }) },
  { method: 'POST', path: /^\/field\/heartbeat$/, handle: () => ({ status: 'accepted' }) },
  { method: 'POST', path: /^\/field\/devices$/, handle: () => ({ status: 'accepted' }) },
  { method: 'POST', path: /^\/field\/device\/revoke$/, handle: () => ({ status: 'accepted' }) },
  { method: 'POST', path: /^\/field\/sos$/, handle: () => ({ id: 'DEMO-SOS-001', status: 'received', message: 'Demo SOS recorded inside practice.' }) },
  { method: 'POST', path: /^\/field\/sos\/DEMO-SOS-001\/follow\/ping$/, handle: () => ({ status: 'accepted' }) },
];

export async function seedNurseDemoData(): Promise<void> {
  const { cacheClients, cacheVisits, cacheHistory, nurseDb } = await import('../offline/db');
  const demoProfile = profile();
  await cacheClients(clients);
  await cacheVisits(visits.map(({ updatedAt: _updatedAt, ...visit }) => visit));
  await cacheHistory(history);
  await nurseDb.meta.put({ key: 'field_profile_display:DEMO-NURSE-001', value: JSON.stringify({ display_name: demoProfile.display_name, email: demoProfile.email, supervisor_name: demoProfile.supervisor_name }) });
  await nurseDb.meta.put({ key: 'field_profile:DEMO-NURSE-001', value: JSON.stringify(demoProfile) });
  const forms = await import('../features/careforms/store');
  await forms.writeBootstrap('DEMO-NURSE-001', { auto_email_copy: false, gates_enabled: false, clients: clients.map((client) => ({ id: client.id, display_name: client.display_name, patient_type: 'General' as const })), documents: docRows });
  await forms.writeRegistrationCache('DEMO-NURSE-001', { unmc_number: 'DEMO-REG-001', unmc_category: 'General', unmc_licence_expiry: null });
}

export const nurseDemoFetch = createDemoFetch(routes, (message) => {
  const target = window as Window & { __nestDemoIssues?: string[] };
  target.__nestDemoIssues ??= [];
  target.__nestDemoIssues.push(message);
  // Say so on screen, so a gap in the practice data is not mistaken for a bug.
  if (message.startsWith('GET ') && message.endsWith('(unknown route)')) {
    window.dispatchEvent(new CustomEvent('nest-demo:disabled', { detail: 'Part of this screen is not available in practice.' }));
  }
});
