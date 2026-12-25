// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DemoBlocked } from '../../../shared/guide/lockdown';
import { adminDemoFetch } from './server';

const api = (path: string, method = 'GET') => adminDemoFetch(new Request(`${window.location.origin}/api/v1${path}`, { method }));

describe('Admin demo API coverage', () => {
  it.each([
    ['/admin/dashboard', 'GET'],
    ['/admin/care/clients', 'GET'],
    ['/admin/care/visits', 'GET'],
    ['/admin/care/ops/backup/health', 'GET'],
    ['/admin/care/ops/backup/drill', 'GET'],
    ['/admin/agreements', 'GET'],
    ['/admin/agreements/template/current', 'GET'],
    ['/admin/billing/invoices', 'GET'],
    ['/admin/users', 'GET'],
    ['/admin/scopes', 'GET'],
    ['/admin/security/auto-sso', 'GET'],
    ['/admin/app-releases', 'GET'],
    ['/admin/app-releases/builds', 'GET'],
    ['/admin/content-transfer/sections', 'GET'],
    ['/admin/reports/summary', 'GET'],
    ['/mail/mailboxes', 'GET'],
    ['/mail/shared', 'GET'],
    ['/mail/settings', 'GET'],
    ['/mail/usage', 'GET'],
    ['/mail/messages', 'GET'],
    ['/mail/diagnostics/inbound', 'GET'],
    ['/admin/push/diagnostics', 'GET'],
  ])('serves %s', async (path, method) => {
    const response = await api(path, method);
    expect(response).toBeInstanceOf(Response);
    expect(response.ok).toBe(true);
    expect(response.headers.get('content-type')).toMatch(/application|text/);
  });

  it('serves complete fictional data for the shared-mailbox and mail-settings tours', async () => {
    const sharedResponse = await api('/mail/shared');
    const shared = await sharedResponse.json();
    expect(shared.items[0]).toMatchObject({
      id: 'DEMO-MAILBOX-001',
      local_part: 'practice',
      address: 'practice@example.invalid',
      members: [{ user_id: 'DEMO-USER-002', role: 'read_only', missing: false }],
    });
    expect(shared.assignable_users).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'DEMO-USER-001', name: 'Demo Administrator' }),
      expect.objectContaining({ id: 'DEMO-USER-002', name: 'Demo Read-only User' }),
    ]));

    const settingsResponse = await api('/mail/settings');
    const settings = await settingsResponse.json();
    expect(settings.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'mail.enabled', type: 'boolean', value: false, is_secret: false }),
      expect.objectContaining({ key: 'mail.max_attachment_mb', type: 'integer', value: 10, minimum: 1, maximum: 50 }),
    ]));

    const usageResponse = await api('/mail/usage');
    expect(await usageResponse.json()).toMatchObject({ today: 0, month: 0, queue: { queued: 0, deferred: 0, failed: 0 }, top_mailboxes: [] });
  });

  it('returns the real screen data shapes for permissions, care settings and cross-app authentication', async () => {
    const scopesResponse = await api('/admin/scopes');
    expect(await scopesResponse.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'clients:read', group: 'Care', label: 'Read client records.' }),
    ]));

    const careSettingsResponse = await api('/admin/care/settings');
    const careSettings = await careSettingsResponse.json();
    expect(careSettings.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'retention.photos_months', type: 'integer', value: 12, default: 12, overridable_at: ['organisation'] }),
    ]));
    expect(careSettings.items.every((item: Record<string, unknown>) => Array.isArray(item.overridable_at))).toBe(true);

    const authResponse = await api('/admin/security/auto-sso');
    expect(await authResponse.json()).toMatchObject({
      master_enabled: false,
      items: expect.arrayContaining([expect.objectContaining({ id: 'DEMO-USER-001', active: true, auto_sso_allowed: false })]),
      total: 2,
      page: 1,
    });
  });


  it('serves the real selected enquiry record shape used by the list and detail screens', async () => {
    const listResponse = await api('/admin/enquiries');
    const listBody = await listResponse.json();
    expect(listBody.items[0]).toMatchObject({
      id: 'DEMO-ENQUIRY-001',
      reference: 'DEMO-ENQUIRY-001',
      name: 'Demo Family Contact',
      phone_e164: '+00000000004',
      area: 'Demo Area',
      services: [{ service_id: 'DEMO-SERVICE-001', name: 'Home care' }],
      status: 'new',
    });

    const detailResponse = await api('/admin/enquiries/DEMO-ENQUIRY-001');
    expect(await detailResponse.json()).toMatchObject({
      id: 'DEMO-ENQUIRY-001',
      relationship: 'parent',
      source: 'manual',
      events: [expect.objectContaining({ kind: 'created', user_id: null })],
    });
  });

  it('serves the NurseDetailPage profile contract and rejects unknown nurse IDs', async () => {
    const response = await api('/admin/care/nurses/DEMO-USER-003/details');
    expect(await response.json()).toMatchObject({
      person: { name: 'Demo Nurse One', email: 'nurse@example.invalid', is_active: true },
      profile: { user_id: 'DEMO-USER-003', staff_number: 'DEMO-STAFF-001', active: true },
      devices: [{ device_id: 'DEMO-DEVICE-001', platform: 'android', has_push_token: false }],
      consents: [{ type: 'field', version: 'demo-v1', source: 'demo-practice' }],
    });
    const missing = await api('/admin/care/nurses/DEMO-USER-999/details');
    expect(missing.status).toBe(404);
  });

  it('serves the real careers and recruitment detail shapes for their record tours', async () => {
    const jobsResponse = await api('/admin/jobs');
    const jobs = await jobsResponse.json();
    expect(jobs.items[0]).toMatchObject({
      id: 'DEMO-JOB-001',
      title: { en: 'Demo Care Assistant' },
      department: 'care',
      location: 'Demo Area',
      published: false,
    });
    const jobResponse = await api('/admin/jobs/DEMO-JOB-001');
    expect(await jobResponse.json()).toMatchObject({
      id: 'DEMO-JOB-001',
      description: { en: expect.stringContaining('Fictional') },
      requirements: { en: expect.any(String) },
      closed_at: null,
    });

    const applicationsResponse = await api('/admin/applications');
    const applications = await applicationsResponse.json();
    expect(applications.items[0]).toMatchObject({
      id: 'DEMO-APPLICATION-001',
      name: 'Demo Applicant',
      job_id: 'DEMO-JOB-001',
      stage: 'received',
      applied_at: expect.any(String),
    });
    const detailResponse = await api('/admin/applications/DEMO-APPLICATION-001');
    expect(await detailResponse.json()).toMatchObject({
      id: 'DEMO-APPLICATION-001',
      email: 'applicant@example.invalid',
      cv_available: false,
      education: [expect.objectContaining({ id: 'DEMO-EDUCATION-001' })],
      events: [expect.objectContaining({ text: expect.stringContaining('Fictional') })],
    });
  });

  it('returns not-found for message previews outside the selected fictional applicant', async () => {
    const response = await api('/admin/applications/DEMO-APPLICATION-999/message');
    expect(response.status).toBe(404);
  });

  it('returns distinct release-build and version responses and stores only practice builds', async () => {
    const versionsResponse = await api('/admin/app-releases/builds/versions');
    expect(await versionsResponse.json()).toMatchObject({
      apps: {
        nurse: { current: '0.0.0-demo', next: { apk: '1.0.0', web: '0.0.1' } },
        admin: { current: '0.0.0-demo', next: { apk: '1.0.0', web: '0.0.1' } },
      },
    });
    const buildsResponse = await api('/admin/app-releases/builds');
    expect(await buildsResponse.json()).toMatchObject({
      repo: 'demo/nest',
      items: [expect.objectContaining({ tag: 'demo-admin-web-0.0.0', state: 'succeeded', url: null })],
    });
    const batch = await adminDemoFetch(new Request(`${window.location.origin}/api/v1/admin/app-releases/builds/batch`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ target: 'nurse-web', version: '0.0.1' }] }),
    }));
    expect(await batch.json()).toMatchObject({ items: [expect.objectContaining({ target: 'nurse-web', version: '0.0.1', ok: true })] });
  });

  it('serves and mutates SMS controls only in the demo fixture', async () => {
    const response = await api('/admin/care/sms/settings');
    expect(await response.json()).toMatchObject({ provider: 'demo', test_message_only: true, test_number: '+00000000000' });

    const careSettings = await api('/admin/care/settings');
    expect(await careSettings.json()).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ id: 'sms.monthly_cap', value: 0 }),
        expect.objectContaining({ id: 'sms.test_number', value: '+00000000000' }),
      ]),
    });

    const capUpdate = await adminDemoFetch(new Request(`${window.location.origin}/api/v1/admin/care/settings/sms.monthly_cap`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: 5 }),
    }));
    expect(await capUpdate.json()).toMatchObject({ id: 'sms.monthly_cap', value: 5 });

    const numberUpdate = await adminDemoFetch(new Request(`${window.location.origin}/api/v1/admin/care/settings/sms.test_number`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: '+00000000009' }),
    }));
    expect(await numberUpdate.json()).toMatchObject({ id: 'sms.test_number', value: '+00000000009' });

    const snapshot = await api('/admin/care/sms/settings');
    expect(await snapshot.json()).toMatchObject({ provider: 'demo', monthly_cap: 5, test_number: '+00000000009' });
  });

  it('keeps practice mutations inside the fake API', async () => {
    const response = await api('/admin/care/alerts/DEMO-ALERT-001/acknowledge', 'POST');
    expect(response.ok).toBe(true);
    expect(await response.json()).toMatchObject({ status: 'accepted', practice: true });
  });

  it('rejects destinations that are not explicitly configured', async () => {
    await expect(api('/admin/not-a-real-demo-route')).rejects.toBeInstanceOf(DemoBlocked);
  });
});
