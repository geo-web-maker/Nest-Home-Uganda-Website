import { ADMIN_NAV } from '../features/admin/nav';
import type { GuideTourDefinition, GuideTourStep } from '../../../shared/guide/tourTypes';

const steps: Record<string, GuideTourStep[]> = {
  '/': [
    { anchor: 'admin.page', title: 'Dashboard overview', body: 'Review the service summary and the items highlighted for attention.' },
    { anchor: 'admin.list', title: 'Items needing attention', body: 'Open an item from the dashboard to review the underlying record.' },
    { anchor: 'admin.action', title: 'Open enquiries', body: 'Open the enquiries queue to review incoming requests and follow up through the approved workflow.' },
  ],
  '/enquiries': [
    { anchor: 'admin.list', title: 'Enquiry list', body: 'Use the list to find incoming website enquiries and check their current status.' },
    { anchor: 'admin.record', title: 'Open an enquiry', body: 'Open a record to review the contact details, question and response history.' },
    { anchor: 'admin.action', title: 'Open the selected enquiry', body: 'Open the selected fictional enquiry to review its contact details and available response actions.' },
    { anchor: 'admin.page', path: '/enquiries/DEMO-ENQUIRY-001', title: 'Review the enquiry', body: 'Check the fictional enquiry details, status and response history before choosing any follow-up action.' },
  ],
  '/care/clients': [
    { anchor: 'admin.list', title: 'Client list', body: 'Search the client list and review the displayed status and service information.' },
    { anchor: 'admin.record', title: 'Open a client', body: 'Open a client record to review the profile, places, stays and care information.' },
    { anchor: 'admin.action', title: 'Open the selected client', body: 'Select Details on the highlighted fictional client to open its profile. Review the client identity and care information before considering any changes.' },
    { anchor: 'admin.page', path: '/care/clients/DEMO-CLIENT-001', title: 'Review the client profile', body: 'The profile shows the client details, care notes, patient-form configuration and linked places. Changes are practice-only.' },
  ],
  '/care/places': [
    { anchor: 'admin.list', title: 'Places and stays', body: 'Review the places associated with clients and the stay information recorded for each place.' },
    { anchor: 'admin.record', title: 'Open a place', body: 'Open a place record to check its address and linked client stays.' },
    { anchor: 'admin.action', title: 'Refresh the place list', body: 'Refresh the current place records to see the latest practice data. This does not contact the live service.' },
  ],
  '/care/nurses': [
    { anchor: 'admin.list', title: 'Nurse list', body: 'Find a nurse and review the profile and assignment information shown in the list.' },
    { anchor: 'admin.record', title: 'Open a nurse', body: 'Open the nurse profile to check their account, supervisor and device information.' },
    { anchor: 'admin.action', title: 'Open the selected nurse', body: 'Select Details on the highlighted fictional nurse to open the profile. Review identity, assignment and device information before any authorised change.' },
    { anchor: 'admin.page', path: '/care/nurses/DEMO-USER-003', title: 'Review the nurse profile', body: 'Check the account, nurse profile, supervisor, device and consent information. Do not change access or credentials unless the live task is approved.' },
  ],
  '/care/visits': [
    { anchor: 'admin.list', title: 'Visit list', body: 'Review scheduled and completed visits and use the filters to locate a visit.' },
    { anchor: 'admin.record', title: 'Open a visit', body: 'Check the client, assigned nurse, schedule and visit status.' },
    { anchor: 'admin.action', title: 'Open the selected visit', body: 'Select Review on the highlighted fictional visit to open its timeline and supporting information.' },
    { anchor: 'admin.page', path: '/care/visits/DEMO-VISIT-001', title: 'Review the visit timeline', body: 'Review the fictional visit timeline, event verification, notes and supporting records. Practice changes do not affect live care records.' },
  ],
  '/care/schedule': [
    { anchor: 'admin.list', title: 'Schedule view', body: 'Choose the period and review visits alongside the assigned nurses.' },
    { anchor: 'admin.record', title: 'Review a scheduled visit', body: 'Open a visit to check the assigned client, nurse, time and stay.' },
    { anchor: 'admin.action', title: 'Create or assign a visit', body: 'Only users with visits:write can create or assign a visit. Check availability and overlap warnings before saving.', scopes: ['visits:write'] },
  ],
  '/care/alerts': [
    { anchor: 'admin.list', title: 'Alert queue', body: 'Review open alerts and their age, type and current status.' },
    { anchor: 'admin.record', title: 'Open an alert', body: 'Read the alert details and the related visit before taking action.' },
    { anchor: 'admin.action', title: 'Acknowledge the demo alert', body: 'Acknowledge this fictional alert to record that it has been reviewed. The practice server does not send a live notification.', scopes: ['alerts:write'] },
  ],
  '/care/sos': [
    { anchor: 'admin.list', title: 'Live SOS queue', body: 'Review incoming cases. Treat every non-test open case as urgent and follow the organisation emergency procedure.' },
    { anchor: 'admin.record', title: 'Open an SOS case', body: 'Check the nurse, case status and recorded information. Use the contact procedure for the incident.' },
    { anchor: 'admin.action', title: 'Open an SOS case', body: 'Open the selected case to review its nurse, status and recorded information. Handle a real incident through the live SOS process, never through practice data.' },
  ],
  '/care/timesheets': [
    { anchor: 'admin.list', title: 'Timesheet periods', body: 'Find the nurse and period that needs review. Check recorded visit totals and status.' },
    { anchor: 'admin.record', title: 'Open a timesheet', body: 'Review hours against the visit records and any nurse explanation.' },
    { anchor: 'admin.action', title: 'Open timesheet review', body: 'Open the selected period to inspect recorded hours and issues. This step only opens the record.', },
    { anchor: 'admin.dialogAction', title: 'Approve the demo timesheet', body: 'Approve only after checking the practice period totals. The demo server records this only in practice data.', scopes: ['timesheets:write'] },
  ],
  '/agreements': [
    { anchor: 'admin.list', title: 'Agreement list', body: 'Find the agreement by client or reference and check its current status.' },
    { anchor: 'admin.record', title: 'Open an agreement', body: 'Review the client, clauses, delivery status and signature evidence.' },
    { anchor: 'admin.action', title: 'Create or send', body: 'Check the client and agreement version before creating or sending an agreement.', scopes: ['agreements:write'] },
    { title: 'Void warning', body: 'Voiding is consequential. Use it only for an approved correction after confirming the agreement, reason and required authenticator verification.', scopes: ['agreements:void'] },
  ],
  '/billing': [
    { anchor: 'admin.list', title: 'Invoice list', body: 'Find the invoice or client and check the invoice status and amount.' },
    { anchor: 'admin.record', title: 'Open an invoice', body: 'Review the client, service dates, invoice lines, totals and payment history.' },
    { anchor: 'admin.action', title: 'Start an invoice draft', body: 'Open a new invoice draft, check the client and every line, then save it for review. Do not issue an invoice from practice.', scopes: ['billing:write'] },
    { title: 'Issue and void warning', body: 'Issuing locks an invoice. A correction requires a deliberate void and replacement. Use Void only with billing:void and the required approval and verification.', scopes: ['billing:void'] },
  ],
  '/users': [
    { anchor: 'admin.list', title: 'User accounts', body: 'Find the account and review its identity, status and assigned scopes.' },
    { anchor: 'admin.record', title: 'Open a user', body: 'Check the account details and current scope set before changing access.' },
    { anchor: 'admin.action', title: 'Invite or update access', body: 'Users with users:write can invite accounts and edit access after approval. Deactivation and sign-out can revoke access and active sessions.', scopes: ['users:write'] },
  ],
  '/permissions': [
    { anchor: 'admin.list', title: 'Permission catalogue', body: 'Find the scope you need to understand and read its description.' },
    { anchor: 'admin.record', title: 'Review a scope', body: 'Check which screens and actions the scope grants.' },
    { anchor: 'admin.action', title: 'Find a person', body: 'Enter a name or email to filter the permission matrix. This screen explains direct scopes; make access changes from the Users screen after approval.', advance: { event: 'input' } },
  ],
  '/mail': [
    { anchor: 'admin.list', title: 'Mailbox and messages', body: 'Choose a mailbox and review the messages available to your account.' },
    { anchor: 'admin.record', title: 'Select a message', body: 'Select the fictional message to show its sender, recipients, subject and content before responding.', advance: { event: 'click' } },
    { anchor: 'admin.action', title: 'Reply to the selected message', body: 'Use Reply after checking the sender, recipients and content. The practice mailbox is fictional; do not enter a real recipient.', scopes: ['mail:use'] },
  ],
  '/content': [
    { anchor: 'admin.list', title: 'Content items', body: 'Find the page or content item and check whether it is a draft or published.' },
    { anchor: 'admin.record', title: 'Review content', body: 'Check the text, links, images and page preview.' },
    { anchor: 'admin.action', title: 'Edit the selected item', body: 'Open the selected fictional content item. Edit with content:write. Publish only with content:publish after the copy, links, media and approval have been checked.', scopes: ['content:write'] },
    { title: 'Publication warning', body: 'Publishing makes content public. Verify the final preview and approval before publishing.', scopes: ['content:publish'] },
  ],
  '/settings': [
    { anchor: 'admin.list', title: 'Settings areas', body: 'Choose the settings area that matches the task. Read the description and current value first.' },
    { anchor: 'admin.record', title: 'Review a setting', body: 'Check the setting value and understand which users or services it affects.' },
    { anchor: 'admin.action', title: 'Save a change', body: 'Only users with settings:write can save changes. Confirm the effect before applying the new value.', scopes: ['settings:write'] },
  ],
};

Object.assign(steps, {
  '/app-center': [
    { anchor: 'admin.page', title: 'Installed app version', body: 'Check the installed admin application version and the build information shown for this device.' },
    { anchor: 'admin.list', title: 'Release information', body: 'Review available release information and compatibility notes before choosing an update.' },
    { anchor: 'admin.action', title: 'Check for updates', body: 'Select Check for updates to refresh the available release information. Do not interrupt an installation after it begins.' },
  ],
  '/feedback': [
    { anchor: 'admin.list', title: 'Feedback forms', body: 'Review the available forms and their response totals. Use the status and search controls to narrow the list.' },
    { anchor: 'admin.record', title: 'Open a feedback form', body: 'Inspect the form questions and response summary. Only open individual responses when needed for the task.' },
    { anchor: 'admin.action', title: 'Create a feedback form', body: 'Open a new feedback form. Check its questions and access settings before saving or publishing.', scopes: ['feedback:write'] },
  ],
  '/careers': [
    { anchor: 'admin.list', title: 'Vacancy list', body: 'Review job title, publication state, closing date and applicant count.' },
    { anchor: 'admin.record', title: 'Open a vacancy', body: 'Check role details, eligibility, location and closing date before making a change.' },
    { anchor: 'admin.action', title: 'Open the selected vacancy', body: 'Select the highlighted fictional vacancy to open its editor. The next steps use only this practice record.' },
    { anchor: 'admin.page', path: '/careers/DEMO-JOB-001', title: 'Review the vacancy editor', body: 'Check the role, location, requirements, closing date and publication status. This is a fictional draft in the practice server.' },
    { anchor: 'admin.record', path: '/careers/DEMO-JOB-001', title: 'Inspect vacancy details', body: 'Review the complete vacancy form. Publishing makes a vacancy public in the live service, so verify copy, eligibility, dates and approval before doing so.' },
    { anchor: 'admin.action', path: '/careers/DEMO-JOB-001', title: 'Save the practice vacancy', body: 'Press Save to exercise the editor. Do not publish real vacancies without approval; the practice server stores this change only in memory.', scopes: ['jobs:write'] },
  ],
  '/applications': [
    { anchor: 'admin.list', title: 'Application stages', body: 'Filter applications by recruitment stage and review the status shown for each application.' },
    { anchor: 'admin.record', title: 'Open an application', body: 'Review the candidate details and submitted documents relevant to the recruitment decision.' },
    { anchor: 'admin.action', title: 'Open the selected application', body: 'Select the highlighted fictional candidate to open the application record. Handle real applicant information only within the approved recruitment process.' },
    { anchor: 'admin.page', path: '/applications/DEMO-APPLICATION-001', title: 'Review the application', body: 'Review the fictional applicant profile, education, work history, documents and recruitment timeline before making a decision.' },
    { anchor: 'admin.record', path: '/applications/DEMO-APPLICATION-001', title: 'Check hiring progress', body: 'Check the current recruitment stage and the next available transition. Confirm the decision against the organisation recruitment policy.' },
    { anchor: 'admin.action', path: '/applications/DEMO-APPLICATION-001', title: 'Choose the next stage', body: 'Choose the next stage only after the decision is approved. This practice action prepares a fictional decision for review.', scopes: ['applications:write'] },
    { anchor: 'admin.dialogAction', path: '/applications/DEMO-APPLICATION-001', title: 'Save the practice decision', body: 'Press Save for the selected stage, then check the status; no real applicant is contacted or changed.', scopes: ['applications:write'] },
  ],
  '/reports': [
    { anchor: 'admin.page', title: 'Reports overview', body: 'Choose the report that answers the operational question being investigated.' },
    { anchor: 'admin.list', title: 'Choose a report and period', body: 'Set the date range and available filters before viewing results.' },
    { anchor: 'admin.action', title: 'Export report data', body: 'Check the filters and recipient before exporting. Exports may contain personal or operational data.', scopes: ['reports:export'] },
  ],
  '/activity': [
    { anchor: 'admin.list', title: 'Activity log', body: 'Review the recorded activity and use filters to narrow the time period, actor or action.' },
    { anchor: 'admin.record', title: 'Inspect an audit event', body: 'Check the timestamp, actor, action and affected record. Follow the linked record for context.' },
    { anchor: 'admin.action', title: 'Apply audit filters', body: 'Apply the selected audit filters to narrow the activity history. Exports, where separately available, require an approved audit purpose.', advance: { event: 'click' } },
  ],
  '/care/flags': [
    { anchor: 'admin.list', title: 'Care flags', body: 'Find the client or flag that needs follow-up and review its status and age.' },
    { anchor: 'admin.record', title: 'Review a flag', body: 'Open the flag and read the reason and linked care context before responding.' },
    { anchor: 'admin.action', title: 'Open flag resolution', body: 'Open the resolution form for the selected fictional flag and enter a clear practice note.', scopes: ['flags:write'] },
    { anchor: 'admin.dialogAction', title: 'Save the resolution note', body: 'Submit the practice note to complete the flag exercise. This updates only the in-memory demo fixture.', scopes: ['flags:write'] },
  ],
  '/care/team': [
    { anchor: 'admin.list', title: 'Team availability', body: 'Review nurse availability and the visits assigned to each team member.' },
    { anchor: 'admin.record', title: 'Review an assignment', body: 'Open the visit or nurse details and check availability before changing a schedule.' },
    { anchor: 'admin.action', title: 'Refresh team status', body: 'Refresh the team availability snapshot before making decisions from last-seen and visit information.' },
  ],
  '/billing/receipts': [
    { anchor: 'admin.list', title: 'Receipt list', body: 'Find receipts by reference, date or linked invoice and review payment status.' },
    { anchor: 'admin.record', title: 'Open a receipt', body: 'Verify the payment date, amount, method and invoice reference.' },
    { anchor: 'admin.action', title: 'Receipt follow-up', body: 'Use the available print or export action. Do not alter a receipt to rewrite a payment history.', scopes: ['billing:read'] },
  ],
  '/care/dashboard': [
    { anchor: 'admin.page', title: 'Live care summary', body: 'Review the snapshot of scheduled, active, completed and missed visits.' },
    { anchor: 'admin.list', title: 'Operational alerts', body: 'Review the open alerts and on-call indicators. A summary count is not a substitute for opening the underlying case.' },
    { anchor: 'admin.action', title: 'Open the schedule', body: 'Open the Schedule screen from the operational shortcuts to review visits and availability.' },
  ],
  '/care/executive': [
    { anchor: 'admin.page', title: 'Executive care overview', body: 'Review the reported service totals and the period used to calculate them.' },
    { anchor: 'admin.list', title: 'Compare visit statuses', body: 'Compare the displayed status totals and check whether the reporting period matches the question.' },
    { anchor: 'admin.record', title: 'Verify underlying records', body: 'Open the relevant operational screen to verify individual records before relying on aggregate totals.' },
    { anchor: 'admin.action', title: 'Review open alerts', body: 'Open the Alerts queue to inspect the underlying items behind the executive summary.' },
  ],
  '/care/map': [
    { anchor: 'admin.page', title: 'Last-seen map', body: 'Review location markers and the timestamp attached to each last report.' },
    { anchor: 'admin.list', title: 'Find a related visit', body: 'Use the visit information to identify the record associated with a marker.' },
    { anchor: 'admin.record', title: 'Verify visit context', body: 'Open the related visit and confirm its status. A last-reported location is not a live guarantee of someone’s position.' },
    { anchor: 'admin.action', title: 'Refresh recorded positions', body: 'Refresh the server snapshot before reviewing recorded positions. The data is not continuous live tracking.' },
  ],
  '/care/photos': [
    { anchor: 'admin.list', title: 'Photo review queue', body: 'Find photos using the visit, client or date information shown in the queue.' },
    { anchor: 'admin.record', title: 'Inspect a photo record', body: 'Review its visit context, visibility state and audit information before opening the image.' },
    { anchor: 'admin.action', title: 'Open photo hide confirmation', body: 'Choose Hide on the selected fictional photo. The next step records your practice reason.', scopes: ['photos:hide'] },
    { anchor: 'admin.dialogAction', title: 'Confirm hiding the photo', body: 'Enter a reason and confirm. The practice server changes only the demo photo record.', scopes: ['photos:hide'] },
  ],
  '/care/reports/visits': [
    { anchor: 'admin.page', title: 'Care visit report', body: 'Choose the date range and any nurse or client filters required for the report.' },
    { anchor: 'admin.list', title: 'Review report rows', body: 'Check the returned visits, statuses and totals against the selected filters.' },
    { anchor: 'admin.action', title: 'Export visit report', body: 'Preview the result and confirm the reporting period before exporting. Downloads are off in practice.', scopes: ['care-reports:export'] },
  ],
  '/care/notifications': [
    { anchor: 'admin.list', title: 'Notification delivery log', body: 'Find notifications by status and review pending or failed deliveries.' },
    { anchor: 'admin.record', title: 'Inspect a delivery', body: 'Open an event to review its recipient category, delivery attempt and outcome.' },
    { anchor: 'admin.action', title: 'Refresh delivery history', body: 'Refresh the notification delivery log to view the latest recorded attempts. This does not resend a notification.' },
  ],
  '/care/sos/history': [
    { anchor: 'admin.list', title: 'Closed SOS cases', body: 'Find the historical case using the available date and reference filters.' },
    { anchor: 'admin.record', title: 'Review case outcome', body: 'Check acknowledgement, resolution, response notes and audit history.' },
    { anchor: 'admin.action', title: 'Open a historical case', body: 'Open the selected historical case to review its outcome and audit history. Historical safety records must not be edited or removed outside the approved correction process.' },
  ],
  '/care/on-call': [
    { anchor: 'admin.list', title: 'On-call roster', body: 'Review coverage periods and identify gaps between the configured on-call shifts.' },
    { anchor: 'admin.record', title: 'Check a coverage entry', body: 'Verify the responsible person, coverage period and contact destination.' },
    { anchor: 'admin.action', title: 'Update on-call coverage', body: 'Save changes only after verifying the contacts and obtaining approval for the coverage change.', scopes: ['carecfg:write'] },
  ],
  '/care/sos-procedure': [
    { anchor: 'admin.page', title: 'Approved SOS procedure', body: 'Read the current procedure status and the limits shown at the top of this page.' },
    { anchor: 'admin.list', title: 'Review procedure fields', body: 'Check the required owner, response target, escalation, reporting and contact sections before saving changes.' },
    { anchor: 'admin.action', title: 'Save a practice draft', body: 'A user with carecfg:write can save a draft in practice. Approval requires the separate system:manage scope and complete evidence.', scopes: ['carecfg:write'] },
  ],
  '/care/settings': [
    { anchor: 'admin.list', title: 'Care settings catalogue', body: 'Find the setting by its group and read its current value and description.' },
    { anchor: 'admin.record', title: 'Review setting impact', body: 'Check which workflows, users or data are affected by the setting.' },
    { anchor: 'admin.action', title: 'Save a practice setting', body: 'Press Save to practise with the fictional retention value. The demo server changes only its in-memory fixture.', scopes: ['carecfg:write'] },
  ],
  '/care/setting-catalogue': [
    { anchor: 'admin.list', title: 'Setting catalogue', body: 'Browse the available care settings and identify the setting key relevant to the task.' },
    { anchor: 'admin.record', title: 'Read a setting definition', body: 'Review the description, accepted values, defaults and scope required to change the setting.' },
    { anchor: 'admin.action', title: 'Filter the catalogue', body: 'Use the search or group filter to narrow the setting definitions. Apply approved value changes from Care settings with carecfg:write.', advance: { event: 'input' } },
  ],
  '/care/data-retention': [
    { anchor: 'admin.list', title: 'Retention schedules', body: 'Review the retention duration and legal or operational basis for each data group.' },
    { anchor: 'admin.record', title: 'Inspect a retention rule', body: 'Check the data category, configured duration, approval and recovery evidence.' },
    { anchor: 'admin.action', title: 'Save a practice retention value', body: 'Change the demo photo-retention period only to practise the form. This does not change live policy or run a deletion job.', scopes: ['carecfg:write'] },
  ],
  '/care/sms': [
    { anchor: 'admin.list', title: 'SMS configuration', body: 'Review the configured SMS provider, delivery controls and monthly usage limits.' },
    { anchor: 'admin.record', title: 'Inspect an SMS setting', body: 'Check the setting value and the effect on emergency or operational notifications.' },
    { anchor: 'admin.action', title: 'Enter a practice test destination', body: 'Use only the fictional destination shown in the practice record. Never enter a real phone number into a demo session.', scopes: ['carecfg:write'], advance: { event: 'change' } },
    { anchor: 'admin.dialogAction', title: 'Save the practice SMS controls', body: 'Press Save for the fictional setting. This does not send SMS or change the live provider configuration.', scopes: ['carecfg:write'], advance: { event: 'click' } },
  ],
  '/care/readiness': [
    { anchor: 'admin.list', title: 'Care readiness checklist', body: 'Review each readiness check and its current state.' },
    { anchor: 'admin.record', title: 'Inspect an unmet check', body: 'Open the check details and identify the owner and evidence needed to resolve it.' },
    { anchor: 'admin.action', title: 'Record readiness evidence', body: 'Mark a check complete only when the required evidence has been verified.', scopes: ['carecfg:write'] },
  ],
  '/care/data-requests': [
    { anchor: 'admin.list', title: 'Data request queue', body: 'Find the data request and review its status, request type and due date.' },
    { anchor: 'admin.record', title: 'Verify request and identity', body: 'Choose a fictional client. In live work, check identity, scope, approval and the records affected before proceeding.', advance: { event: 'change' } },
    { anchor: 'admin.action', title: 'Preview a practice export', body: 'Choose a fictional client and preview the export. No live data leaves the practice frame and no request is completed.', scopes: ['system:manage'] },
  ],
  '/app-releases': [
    { anchor: 'admin.list', title: 'Release history', body: 'Review release versions, build state and the availability of the latest package.' },
    { anchor: 'admin.record', title: 'Inspect a release', body: 'Check app target, version, build result and release notes.' },
    { anchor: 'admin.action', title: 'Choose a build', body: 'Select Web update for both to see the version numbers. A release build can affect installed devices, so verify the target, version and release checklist before pressing Start.', scopes: ['system:manage'] },
  ],
  '/backups': [
    { anchor: 'admin.list', title: 'Backup health', body: 'Review the latest backup status, age and storage destination.' },
    { anchor: 'admin.record', title: 'Inspect restore evidence', body: 'Check the most recent restore drill and whether the backup could be restored.' },
    { anchor: 'admin.action', title: 'Refresh backup health', body: 'Refresh the displayed backup status before relying on it. A successful upload does not prove a backup can be restored; confirm encryption, retention and restore verification.' },
  ],
  '/cross-app-auth': [
    { anchor: 'admin.page', title: 'Cross-app authentication', body: 'Review the master and per-user automatic sign-in controls and their effective state.' },
    { anchor: 'admin.list', title: 'Inspect access policy', body: 'Check the policy, allowed applications and recent configuration status.' },
    { anchor: 'admin.action', title: 'Change authentication policy', body: 'This affects account access across applications. Make changes only with explicit system-owner approval.', scopes: ['system:manage'] },
  ],
  '/mail/shared': [
    { anchor: 'admin.list', title: 'Shared mailboxes', body: 'Review shared mailbox names, active state and assigned members.' },
    { anchor: 'admin.record', title: 'Inspect mailbox membership', body: 'Open a mailbox and verify each member and their access level.' },
    { anchor: 'admin.action', title: 'Choose a member', body: 'Select the approved Demo user who should receive access to this shared mailbox. The practice list excludes people who are already members.', scopes: ['mail:shared:manage'], advance: { event: 'change' } },
    { anchor: 'admin.dialogAction', title: 'Assign the selected member', body: 'Assigning a member changes access to shared messages. Verify the person and access role before confirming.', scopes: ['mail:shared:manage'], advance: { event: 'click' } },
  ],
  '/mail/settings': [
    { anchor: 'admin.list', title: 'Mail settings', body: 'Review mail delivery, limits, allowed file types and configured provider options.' },
    { anchor: 'admin.record', title: 'Inspect a setting', body: 'Read the current value and understand its effect on all mail users.' },
    { anchor: 'admin.action', title: 'Change a mail setting', body: 'Edit the highlighted value. Provider secrets and delivery settings affect the whole service; make changes only with approval.', scopes: ['mail:settings:manage'], advance: { event: 'change' } },
    { anchor: 'admin.dialogAction', title: 'Save mail settings', body: 'Press Save for the changed setting, then verify the supported test flow. No live mail service is changed.', scopes: ['mail:settings:manage'] },
  ],
  '/mail/clients': [
    { anchor: 'admin.list', title: 'Mail client policy', body: 'Review supported client versions, minimum intervals and blocked accounts.' },
    { anchor: 'admin.record', title: 'Inspect a client policy', body: 'Check which user groups and app versions will be affected by the policy.' },
    { anchor: 'admin.action', title: 'Update client access policy', body: 'Blocking accounts or old app versions can prevent mail access. Confirm the change and rollout plan before saving.', scopes: ['mail:settings:manage'] },
  ],
  '/diagnostics': [
    { anchor: 'admin.list', title: 'System diagnostics', body: 'Review the status of authentication, push, SMS, release and test-account checks.' },
    { anchor: 'admin.record', title: 'Inspect a diagnostic result', body: 'Open the relevant diagnostic and read its timestamp, status and reported detail.' },
    { anchor: 'admin.action', title: 'Choose a diagnostic section', body: 'Select a diagnostic section to inspect its status and available checks. Run tests only with designated test accounts and destinations.' },
  ],
});


/** A tour is available for each visible navigation destination. */
function defaultAdvance(step: GuideTourStep): GuideTourStep['advance'] {
  if (step.advance) return step.advance;
  switch (step.anchor) {
    // Page, list and selected-record markers are explanatory waypoints. They are
    // deliberately not focus-gated because headings and table rows are not
    // consistently keyboard-focusable across all real screens.
    case 'admin.page':
    case 'admin.list':
    case 'admin.record':
      return undefined;
    // A real action must be performed before the tour advances.
    case 'admin.action':
    case 'admin.dialogAction':
      return { event: 'click' };
    default:
      return undefined;
  }
}

export const ADMIN_TOURS: readonly GuideTourDefinition[] = ADMIN_NAV
  .filter((item) => item.path !== '/guide')
  .map((item) => ({
    key: item.path,
    version: 6,
    path: item.path,
    scopes: item.scopes,
    steps: (steps[item.path] ?? []).map((step) => ({ ...step, advance: defaultAdvance(step) })),
  }));
