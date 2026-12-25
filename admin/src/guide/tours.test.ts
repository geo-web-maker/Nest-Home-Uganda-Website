import { describe, expect, it } from 'vitest';
import { ADMIN_NAV } from '../features/admin/nav';
import { ADMIN_GUIDE_ARTICLES } from './copy';
import { ADMIN_TOURS } from './tours';

describe('admin tours', () => {
  it('has one unique, complete tour for every navigable screen except Guide', () => {
    const expected = ADMIN_NAV.filter((item) => item.path !== '/guide').map((item) => item.path).sort();
    const actual = ADMIN_TOURS.map((tour) => tour.path).sort();
    expect(actual).toEqual(expected);
    expect(new Set(ADMIN_TOURS.map((tour) => tour.key)).size).toBe(ADMIN_TOURS.length);
    for (const tour of ADMIN_TOURS) {
      expect(tour.steps.length, `${tour.path} has no tour steps`).toBeGreaterThanOrEqual(3);
      expect(tour.steps[0]?.anchor, `${tour.path} has no first-screen target`).toBeTruthy();
      expect(tour.steps.every((step) => step.title.trim() && step.body.trim()), `${tour.path} has empty copy`).toBe(true);
      expect(tour.steps.length, `${tour.path} exceeds the guide step limit`).toBeLessThanOrEqual(8);
      const listStep = tour.steps.find((step) => step.anchor === 'admin.list');
      const recordStep = tour.steps.find((step) => step.anchor === 'admin.record');
      const actionSteps = tour.steps.filter((step) => step.anchor === 'admin.action' || step.anchor === 'admin.dialogAction');
      expect(listStep, `${tour.path} has no explicit list or work-area target`).toBeTruthy();
      expect(recordStep || tour.steps.some((step) => step.anchor === 'admin.page'), `${tour.path} has no record or overview target`).toBeTruthy();
      expect(actionSteps.length, `${tour.path} has no explicit action target`).toBeGreaterThan(0);
      for (const actionStep of actionSteps) {
        expect(actionStep.advance?.event, `${tour.path} action "${actionStep.title}" does not wait for user interaction`).toMatch(/^(click|input|change)$/);
      }
      for (const step of tour.steps) {
        expect(
          [undefined, 'admin.page', 'admin.list', 'admin.record', 'admin.action', 'admin.dialogAction'],
          `${tour.path} uses an unregistered target: ${String(step.anchor)}`,
        ).toContain(step.anchor);
      }
    }
  });


  it('uses real detail routes after selecting the explicitly marked practice records', () => {
    const expectations = [
      ['/enquiries', '/enquiries/DEMO-ENQUIRY-001'],
      ['/care/clients', '/care/clients/DEMO-CLIENT-001'],
      ['/care/nurses', '/care/nurses/DEMO-USER-003'],
      ['/care/visits', '/care/visits/DEMO-VISIT-001'],
    ] as const;
    for (const [listPath, detailPath] of expectations) {
      const tour = ADMIN_TOURS.find((item) => item.path === listPath);
      expect(tour?.steps.some((step) => step.anchor === 'admin.action' && step.advance?.event === 'click'), `${listPath} must wait for the real Details/Review link`).toBe(true);
      expect(tour?.steps.some((step) => step.path === detailPath && step.anchor === 'admin.page'), `${listPath} must continue on the actual detail route`).toBe(true);
    }
  });

  it('keeps informational waypoints manually advanceable and interaction steps gated', () => {
    for (const path of ['/care/clients', '/care/nurses', '/care/visits', '/care/places']) {
      const tour = ADMIN_TOURS.find((item) => item.path === path);
      expect(tour?.steps[0]?.advance).toBeUndefined();
      expect(tour?.steps[1]?.advance).toBeUndefined();
    }
    const places = ADMIN_TOURS.find((item) => item.path === '/care/places');
    expect(places?.steps[2]).toMatchObject({ anchor: 'admin.action', advance: { event: 'click' }, title: 'Refresh the place list' });
  });

  it('has article copy for every visible navigation destination', () => {
    for (const item of ADMIN_NAV) {
      expect(ADMIN_GUIDE_ARTICLES[item.path], `Missing article for ${item.path}`).toBeTruthy();
    }
  });

  it('does not teach a write action without its required scope', () => {
    const visits = ADMIN_TOURS.find((tour) => tour.path === '/care/schedule');
    const create = visits?.steps.find((step) => step.title === 'Create or assign a visit');
    expect(create?.scopes).toContain('visits:write');
    const alerts = ADMIN_TOURS.find((tour) => tour.path === '/care/alerts');
    expect(alerts?.steps.find((step) => step.title === 'Acknowledge the demo alert')?.scopes).toContain('alerts:write');
  });

  it('waits for the actual record selection and staged save actions in mail tours', () => {
    const mail = ADMIN_TOURS.find((tour) => tour.path === '/mail');
    expect(mail?.steps[1]).toMatchObject({ anchor: 'admin.record', advance: { event: 'click' } });
    expect(mail?.steps[2]).toMatchObject({ anchor: 'admin.action', advance: { event: 'click' } });

    const settings = ADMIN_TOURS.find((tour) => tour.path === '/mail/settings');
    expect(settings?.steps[2]).toMatchObject({ anchor: 'admin.action', advance: { event: 'change' } });
    expect(settings?.steps[3]).toMatchObject({ anchor: 'admin.dialogAction', advance: { event: 'click' } });
  });

  it('requires member selection before assigning access to a shared mailbox', () => {
    const shared = ADMIN_TOURS.find((tour) => tour.path === '/mail/shared');
    expect(shared?.steps[2]).toMatchObject({ anchor: 'admin.action', advance: { event: 'change' } });
    expect(shared?.steps[3]).toMatchObject({ anchor: 'admin.dialogAction', advance: { event: 'click' } });
    expect(shared?.steps[2]?.scopes).toContain('mail:shared:manage');
    expect(shared?.steps[3]?.scopes).toContain('mail:shared:manage');
  });

  it('opens the selected vacancy and applicant detail screens before their real save controls', () => {
    const careers = ADMIN_TOURS.find((item) => item.path === '/careers');
    expect(careers?.steps).toEqual(expect.arrayContaining([
      expect.objectContaining({ anchor: 'admin.action', title: 'Open the selected vacancy', advance: { event: 'click' } }),
      expect.objectContaining({ anchor: 'admin.page', path: '/careers/DEMO-JOB-001' }),
      expect.objectContaining({ anchor: 'admin.record' }),
      expect.objectContaining({ anchor: 'admin.action', title: 'Save the practice vacancy', advance: { event: 'click' } }),
    ]));

    const applications = ADMIN_TOURS.find((item) => item.path === '/applications');
    expect(applications?.steps).toEqual(expect.arrayContaining([
      expect.objectContaining({ anchor: 'admin.action', title: 'Open the selected application', advance: { event: 'click' } }),
      expect.objectContaining({ anchor: 'admin.page', path: '/applications/DEMO-APPLICATION-001' }),
      expect.objectContaining({ anchor: 'admin.record', title: 'Check hiring progress' }),
      expect.objectContaining({ anchor: 'admin.action', title: 'Choose the next stage', advance: { event: 'click' } }),
      expect.objectContaining({ anchor: 'admin.dialogAction', title: 'Save the practice decision', advance: { event: 'click' } }),
    ]));
  });

  it('requires a practice-only SMS field change before its save action', () => {
    const sms = ADMIN_TOURS.find((item) => item.path === '/care/sms');
    expect(sms?.steps[2]).toMatchObject({ anchor: 'admin.action', advance: { event: 'change' }, scopes: ['carecfg:write'] });
    expect(sms?.steps[3]).toMatchObject({ anchor: 'admin.dialogAction', advance: { event: 'click' }, scopes: ['carecfg:write'] });
  });

  it('uses the selected vacancy and content record controls rather than the header creation shortcuts', () => {
    const careers = ADMIN_TOURS.find((tour) => tour.path === '/careers');
    expect(careers?.steps[2]?.title).toBe('Open the selected vacancy');
    const content = ADMIN_TOURS.find((tour) => tour.path === '/content');
    expect(content?.steps[2]?.title).toBe('Edit the selected item');
  });

  it('keeps every later step on the detail page once a tour has opened a record', () => {
    for (const tour of ADMIN_TOURS) {
      const first = tour.steps.findIndex((step) => step.path);
      if (first === -1) continue;
      const detail = tour.steps[first]?.path;
      for (const step of tour.steps.slice(first)) {
        expect(step.path, `${tour.path} "${step.title}" would jump back to the list`).toBe(detail);
      }
    }
  });
});
