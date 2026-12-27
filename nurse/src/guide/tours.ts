import type { GuideTourDefinition } from '../../../shared/guide/tourTypes';

const FIELD = ['field:use'] as const;
const visit = '/visit/DEMO-VISIT-001';
const active = '/active/DEMO-VISIT-003';
const activeWithPhotos = '/active/DEMO-VISIT-004';

/** Nurse practice tours use the same rendered routes and controls as the live app. */
export const NURSE_TOURS: readonly GuideTourDefinition[] = [
  { key: 'today', version: 2, path: '/', scopes: FIELD, steps: [
    { anchor: 'today.summary', title: 'Your day at a glance', body: 'This summary shows the visits saved for the day, what is complete and what is coming next.' },
    { anchor: 'today.visits', title: 'Your visit list', body: 'Review the scheduled time and status for each visit. Select a visit to open its details.' },
    { anchor: 'visit.open', title: 'Open a visit', body: 'Open the first demo visit to review its location and care instructions.', advance: { event: 'click' } },
    { path: visit, anchor: 'visit.detail', title: 'Review the visit', body: 'Check the client name, scheduled time, address and care instructions before arriving.' },
  ] },
  { key: 'visit-details', version: 2, path: visit, scopes: FIELD, steps: [
    { anchor: 'visit.detail', title: 'Visit details', body: 'Check the client, scheduled time, address and care instructions before confirming arrival.' },
    { anchor: 'visit.arrive', title: 'Confirm arrival', body: 'Use Arrive when you are at the visit location. The app records the action and updates the visit status.', advance: { event: 'click' }, tryIt: true },
    { anchor: 'visit.actions', title: 'Visit actions', body: 'Use the available actions to add a note or open the active visit. Only add photos when the visit rules allow them.' },
  ] },
  { key: 'active-visit', version: 2, path: active, scopes: FIELD, steps: [
    { anchor: 'active.timer', title: 'Active visit timer', body: 'The timer shows the time recorded for this visit. Check the visit status before leaving.' },
    { anchor: 'active.note', title: 'Record a visit note', body: 'Add a short operational note about the work completed. Do not include medical details in operational notes.' },
    { anchor: 'active.leave', title: 'Record departure', body: 'Use Leave when care is complete. Follow the confirmation prompts and finish any required information.', advance: { event: 'click' }, tryIt: true },
  ] },
  { key: 'notes-photos', version: 3, path: activeWithPhotos, scopes: FIELD, steps: [
    { anchor: 'active.note', title: 'Visit notes', body: 'Use Add note to record a concise operational update. Check that it is saved before leaving the visit.' },
    { anchor: 'active.photo', title: 'Photo proof', body: 'Photo actions are shown only when enabled and permitted by the visit rules. Do not photograph a person or private document without the required consent.' },
    { anchor: 'active.leave', title: 'Finish the visit safely', body: 'Check that notes and permitted evidence are saved before leaving. The practice visit remains separate from live records.' },
  ] },
  { key: 'care-forms', version: 3, path: activeWithPhotos, scopes: FIELD, steps: [
    { anchor: 'active.forms', title: 'Care forms', body: 'Open the forms attached to this visit and complete the required fields.' },
    { anchor: 'active.forms-record', title: 'Review a form', body: 'Open a form to check its instructions and required answers before saving.', advance: { event: 'click' }, tryIt: true },
    { anchor: 'active.forms-action', title: 'Save and sign', body: 'Review the completed answers and follow the form-specific signature and submission prompts.', advance: { event: 'click' }, tryIt: true },
  ] },
  { key: 'documents', version: 4, path: '/documents', scopes: FIELD, steps: [
    { anchor: 'documents.list', title: 'Your documents', body: 'Documents available to your account are listed here. Select one to read its instructions.' },
    { anchor: 'documents.record', title: 'Open a document', body: 'Check the document title and version before using it for a care task.', advance: { event: 'click' } },
    { anchor: 'documents.close', title: 'Close the document', body: 'Use Close to return to the document list.', advance: { event: 'click' } },
    { anchor: 'documents.refresh', title: 'Refresh documents', body: 'Use Refresh when online to retrieve the latest document status. The demo server returns fictional records.' },
  ] },
  { key: 'history', version: 3, path: '/history', scopes: FIELD, steps: [
    { anchor: 'history.list', title: 'Past visits', body: 'Completed visits are grouped by date. Check the status and sync label for each record.' },
    { anchor: 'history.record', title: 'Open a past visit', body: 'Select a visit to expand its recorded arrival, departure, duration and reference. Past records are read-only.', advance: { event: 'click' }, tryIt: true },
    { anchor: 'history.details', title: 'Inspect the record', body: 'The expanded details show the scheduled and recorded times, verification status and reference. This history entry cannot be edited.' },
    { anchor: 'history.close', title: 'Close the record', body: 'Use Hide details to return to the past-visit list. Completed history records are read-only.', advance: { event: 'click' }, tryIt: true },
  ] },
  { key: 'timesheets', version: 3, path: '/timesheets', scopes: FIELD, steps: [
    { anchor: 'timesheets.period', title: 'Your hours', body: 'Timesheet periods show the hours recorded from your visits.' },
    { anchor: 'timesheets.list', title: 'Select a period', body: 'Choose a period to inspect its recorded hours and status.', advance: { event: 'click' } },
    { anchor: 'timesheets.detail', title: 'Review period details', body: 'Compare completed visits, issue counts and any explanations shown. Timesheets are read-only in the nurse app.' },
    { anchor: 'timesheets.refresh', title: 'Refresh period data', body: 'Use Refresh when online to check for the latest timesheet status. The demo responds with fictional values.' },
  ] },
  { key: 'mail', version: 2, path: '/mail', scopes: ['field:use', 'mail:use'], steps: [
    { anchor: 'mail.list', title: 'Your mailbox', body: 'Choose a mailbox and review the messages available to your account.' },
    { anchor: 'mail.record', title: 'Read a message', body: 'Open a message and check the sender, subject and full content before replying.', advance: { event: 'click' }, tryIt: true },
    { anchor: 'mail.reply', title: 'Reply to a message', body: 'Use Reply when a response is needed. Check the recipients and message before sending.', advance: { event: 'click' }, tryIt: true },
  ] },
  { key: 'offline', version: 2, path: '/sync', scopes: FIELD, steps: [
    { anchor: 'sync.overview', title: 'Offline work', body: 'Supported work is stored on this device while the connection is unavailable.' },
    { anchor: 'sync.queued', title: 'Items waiting to send', body: 'Review queued visits, notes and photos. Do not discard an item unless you are sure it is no longer needed.' },
    { anchor: 'sync.action', title: 'Send saved work', body: 'Reconnect when possible and use Sync. Check the result before trying an item again.' },
  ] },
  { key: 'safety', version: 2, path: '/', scopes: ['field:use', 'sos:send'], steps: [
    { anchor: 'sos.control', title: 'Practice SOS control', body: 'This is a fictional practice control. It cannot contact anyone. For a real emergency, exit practice and use the live SOS control in the host bar.' },
    { title: 'Real emergency', body: 'The host bar remains outside the demo data. Use its emergency action to close practice and open the live SOS confirmation sheet. Follow your organisation emergency procedure.' },
    { title: 'After an emergency alert', body: 'Keep the live SOS sheet open until the real alert has been reviewed. Use its cancellation period only when the alert was raised accidentally, and follow the organisation procedure.' },
  ] },
  { key: 'profile', version: 4, path: '/profile', scopes: FIELD, steps: [
    { anchor: 'profile.identity', title: 'Your profile', body: 'Check the name and account details shown for your signed-in account.' },
    { anchor: 'profile.settings', title: 'Profile menu', body: 'Each button opens one section. Use Back to Profile to return here.' },
    { anchor: 'profile.saved-work', title: 'Saved work', body: 'This opens your saved work. Keep the app installed until queued work has been sent or resolved.' },
    { anchor: 'profile.sign-out', title: 'Sign out', body: 'Sign out is below the menu. If saved work is waiting, you are asked to confirm first.' },
    { anchor: 'profile.open-devices', title: 'Open My devices', body: 'Tap My devices to see where your account is signed in.', advance: { event: 'click' } },
    { anchor: 'profile.devices', title: 'My devices', body: 'Your first two app devices and first two browsers sign in with your password. A later or removed one may ask for a 6-digit code sent to you. Remove any you do not use or recognise.' },
    { anchor: 'profile.back', title: 'Go back', body: 'Use Back to Profile to return to the menu.', advance: { event: 'click' } },
  ] },
  { key: 'device-help', version: 2, path: '/app-center', scopes: FIELD, steps: [
    { anchor: 'app-center.version', title: 'Installed version', body: 'Check the version currently installed on this device and the update information shown.' },
    { anchor: 'app-center.update', title: 'App updates', body: 'Use Check for updates to retrieve the latest release information. A download or install is not required for this practice step.', advance: { event: 'click' }, tryIt: true },
    { anchor: 'app-center.version', title: 'Before installing', body: 'Install updates only from the organisation-approved channel. Keep the device powered and connected, and do not uninstall the app while work is waiting to sync.' },
  ] },
];
