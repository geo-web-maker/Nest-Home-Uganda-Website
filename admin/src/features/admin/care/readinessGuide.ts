/**
 * Plain-language help for every go-live check. The server decides each check's status; this file only
 * says what the check means and how to finish it. A check the server adds later still shows, with a
 * generic editor built from its setting type.
 */
export type GuideKind = 'toggle' | 'number' | 'line' | 'text' | 'list' | 'link' | 'info';

export interface ReadinessGuide {
  title: string;
  group: 'care' | 'privacy' | 'location' | 'retention' | 'hosting' | 'team' | 'sos';
  /** One sentence: why this matters. */
  why: string;
  kind: GuideKind;
  /** Steps shown under a to-do item. */
  how?: string[];
  unit?: string;
  min?: number;
  max?: number;
  /** For `toggle`: the sentence the person ticks to confirm. */
  confirm?: string;
  /** For `link`: where to finish the work. */
  to?: string;
  toLabel?: string;
  /** For `line`: offers a version such as v1-2026-12-15 beside the field. */
  suggestsVersion?: boolean;
}

export const GROUP_LABELS: Record<ReadinessGuide['group'], string> = {
  care: 'Care module',
  privacy: 'Privacy and consent',
  location: 'Location checks',
  retention: 'How long data is kept',
  hosting: 'Backups and hosting',
  team: 'Team',
  sos: 'SOS',
};

export const READINESS_GUIDE: Record<string, ReadinessGuide> = {
  'care.module_enabled': {
    title: 'Switch the care module on', group: 'care', kind: 'toggle',
    why: 'Nurses cannot check in to visits until the care module is on.',
    confirm: 'Turn the care module on',
  },
  'field.max_accuracy_m': {
    title: 'Best location accuracy for a check-in', group: 'location', kind: 'number', unit: 'metres', min: 1, max: 1000,
    why: 'A check-in is refused when the phone reports a position less accurate than this.',
    how: ['100 metres suits most homes in Kampala.', 'Use a smaller number only if your nurses have good GPS signal.'],
  },
  'geo.default_radius_m': {
    title: 'Default distance from the home', group: 'location', kind: 'number', unit: 'metres', min: 50, max: 1000,
    why: 'How close a nurse must be to the client home to arrive. A place can set its own.',
    how: ['150 metres is the usual starting point.'],
  },
  'geo.max_accuracy_m': {
    title: 'Best accuracy for the distance check', group: 'location', kind: 'number', unit: 'metres', min: 1, max: 1000,
    why: 'A reading less accurate than this is not used to decide if the nurse is at the home.',
  },
  'privacy.notice_text': {
    title: 'Privacy notice text', group: 'privacy', kind: 'text',
    why: 'Clients and nurses are shown this notice. It must be approved by whoever is responsible for privacy.',
    how: ['Paste the approved notice.', 'Then set its version below.'],
  },
  'privacy.notice_version': {
    title: 'Privacy notice version', group: 'privacy', kind: 'line', suggestsVersion: true,
    why: 'Recorded with each acknowledgement, so you know which wording a person saw.',
    how: ['Change the version every time the notice text changes.'],
  },
  'consent.location_text': {
    title: 'Location consent text', group: 'privacy', kind: 'text',
    why: 'Shown to a nurse before the app records their position.',
  },
  'consent.location_version': {
    title: 'Location consent version', group: 'privacy', kind: 'line', suggestsVersion: true,
    why: 'Recorded with each consent, like the privacy notice version.',
  },
  'app.location_disclosure': {
    title: 'Location disclosure in the app', group: 'privacy', kind: 'text',
    why: 'The short message shown before the phone asks for location permission. Google Play requires it.',
  },
  'photos.guidance': {
    title: 'Photo guidance for nurses', group: 'privacy', kind: 'text',
    why: 'Tells nurses what may and may not be photographed.',
  },
  'sms.test_number': {
    title: 'Phone number for test texts', group: 'care', kind: 'line',
    why: 'Used to check that text messages arrive before go-live. Use a number you hold, for example +2567XXXXXXXX.',
  },
  'retention.coordinates_months': {
    title: 'Keep location history for', group: 'retention', kind: 'number', unit: 'months', min: 1, max: 120,
    why: 'Older location points are deleted after this time.',
  },
  'retention.photos_months': {
    title: 'Keep visit photos for', group: 'retention', kind: 'number', unit: 'months', min: 1, max: 120,
    why: 'Older photos are deleted after this time.',
  },
  'retention.sos_months': {
    title: 'Keep SOS records for', group: 'retention', kind: 'number', unit: 'months', min: 1, max: 120,
    why: 'Older SOS cases are deleted after this time.',
  },
  'retention.requests_months': {
    title: 'Keep data requests for', group: 'retention', kind: 'number', unit: 'months', min: 1, max: 120,
    why: 'Closed data requests are deleted after this time.',
  },
  'ops.database_tier_ok': {
    title: 'Database plan can carry live data', group: 'hosting', kind: 'toggle',
    why: 'Free database plans have no backups and can be paused. Live client records need a paid plan.',
    how: ['Open your database provider and check the plan.', 'Tick the box only when the plan includes automatic backups.'],
    confirm: 'I checked: the database plan includes automatic backups',
  },
  'ops.database_off_m0': {
    title: 'Database is not on the free M0 tier', group: 'hosting', kind: 'toggle',
    why: 'The free MongoDB M0 cluster has no backups and limited storage.',
    how: ['Open MongoDB Atlas and look at the cluster tier.', 'It must be M10 or higher.'],
    confirm: 'I checked: the database is M10 or higher',
  },
  'ops.restore_test_passed': {
    title: 'A restore test worked', group: 'hosting', kind: 'toggle',
    why: 'A backup only counts once you have restored it somewhere safe and seen the data come back.',
    how: ['Restore the latest backup into a new, separate database.', 'Open it and check recent clients and visits are there.', 'Write the date in your recovery notes, then tick the box.'],
    confirm: 'I restored a backup and the data was complete',
  },
  'team.supervisor_and_nurse': {
    title: 'A supervisor with at least one nurse', group: 'team', kind: 'link', to: '/care/nurses', toLabel: 'Open nurses',
    why: 'Alerts and reviews go to a nurse\'s supervisor.',
    how: ['Open a nurse and choose their supervisor.'],
  },
  'sos.responder_configured': {
    title: 'An SOS responder is set', group: 'sos', kind: 'toggle',
    why: 'Someone must be named to answer an SOS.', confirm: 'A responder is set up and knows their role',
  },
  'sms.enabled': {
    title: 'Text messages are on for SOS', group: 'sos', kind: 'toggle',
    why: 'SOS alerts are sent by text.', confirm: 'Turn text messages on',
  },
  'sos.emergency_numbers': {
    title: 'Emergency phone numbers', group: 'sos', kind: 'list',
    why: 'The numbers shown to a nurse when they raise an SOS. One per line.',
  },
  frontend_url: {
    title: 'Secure link address', group: 'sos', kind: 'info',
    why: 'Links in SOS texts need the website address.',
    how: ['In Render, open the backend service, then Environment.', 'Set FRONTEND_URL to https://admin.bhcug.com and redeploy.'],
  },
};

/** v1-2026-12-15 style version, from a date. */
export function suggestVersion(now = new Date()): string {
  return `v1-${now.toISOString().slice(0, 10)}`;
}
