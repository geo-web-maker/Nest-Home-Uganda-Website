export const ADMIN_GUIDE_COPY = {
  title: 'Guide',
  intro: 'Task-based help for the areas your account can access. Topics follow the same permission rules as the main navigation.',
  toursTitle: 'Guided tours',
  toursNotice: 'Practice tours use the real admin screens with fictional records and cannot update live client or staff data. They are enabled only in preview builds until the owner records desktop, phone and Android acceptance.',
  fullTour: 'Take the full tour',
  searchLabel: 'Search the guide',
  searchPlaceholder: 'Search topics or areas',
  noResults: 'No guide topics match that search.',
  openSection: 'Open section',
  showDemo: 'Show me (demo)',
  important: 'Important:',
  fallbackSummary: (title: string) => `Use this area to review ${title} information available to your account.`,
  openFromNavigation: (title: string) => `Open ${title} from the navigation.`,
  reviewRecords: 'Review the records, status information and available controls on the page.',
  usePermittedActions: 'Use only actions that are available to your account and follow your organisation procedure.',
};

export type AdminGuideArticle = { summary: string; steps: readonly string[]; warning?: string };

export type AdminGuideScopedSteps = { scopes: readonly string[]; steps: readonly string[] };

export const ADMIN_GUIDE_ARTICLES: Record<string, AdminGuideArticle> = {
  '/': {
    summary: 'Review the latest service activity and the items highlighted for attention.',
    steps: ['Open Dashboard from the navigation.', 'Review the summary cards and the items listed below them.', 'Use View enquiries to open the enquiry list when you need to follow up.'],
  },
  '/enquiries': {
    summary: 'Review incoming enquiries and open a record when it needs a response.',
    steps: ['Open Enquiries.', 'Use the available search and filters to find the record.', 'Open the record to review its details and any response history.', 'Use the actions shown on the record that your scopes allow.'],
  },
  '/care/clients': {
    summary: 'Find a client record and review the care information available to your account.',
    steps: ['Open Clients.', 'Search for the client or use the list controls.', 'Open the client record to review its details and related care information.'],
  },
  '/care/places': {
    summary: 'Review the places and stays associated with care delivery.',
    steps: ['Open Places & stays.', 'Find the place in the list.', 'Open its record and review the address and stay information shown.'],
  },
  '/care/nurses': {
    summary: 'Find a nurse profile and review the account and assignment information available to you.',
    steps: ['Open Nurses.', 'Find the nurse using the list controls.', 'Open the nurse record and review its current information.'],
  },
  '/care/visits': {
    summary: 'Review scheduled and completed visits and open a visit for its details.',
    steps: ['Open Visits.', 'Use the list filters to find the required visit.', 'Open the visit to review its schedule, status and recorded events.'],
  },
  '/care/schedule': {
    summary: 'Review the visit schedule and check nurse availability.',
    steps: ['Open Schedule.', 'Choose the date or range you need to review.', 'Check the displayed visit and nurse availability for the period.'],
  },
  '/care/alerts': {
    summary: 'Review alerts and their current status.',
    steps: ['Open Alerts.', 'Review the alert status and details.'],
  },
  '/care/sos': {
    summary: 'Review incoming SOS cases and follow the organisation emergency procedure.',
    steps: ['Open SOS.', 'Open the active case to review the information available.', 'Follow the on-call and emergency procedure.'],
  },
  '/care/timesheets': {
    summary: 'Review submitted and outstanding nurse timesheets.',
    steps: ['Open Timesheets.', 'Find the nurse and period you need to review.', 'Open the timesheet and review its recorded hours and status.'],
  },
  '/agreements': {
    summary: 'Review client agreements and their signing status.',
    steps: ['Open Agreements.', 'Find the agreement by client or reference.', 'Open the agreement to review its status and signing information.'],
    warning: 'Voiding an agreement is a consequential action. Confirm the agreement, reason and required authenticator verification before proceeding.',
  },
  '/billing': {
    summary: 'Review invoices, receipts and their payment timelines.',
    steps: ['Open Billing.', 'Find the invoice or client you need.', 'Review the client, service dates, items, totals and payment history.'],
    warning: 'Issuing locks an invoice permanently. A correction requires a deliberate void and replacement. Check the details before issuing or voiding.',
  },
  '/users': {
    summary: 'Review staff accounts and the scopes assigned to each account.',
    steps: ['Open Users and scopes.', 'Find the account and review its current scopes and account status.'],
    warning: 'Changing scopes, signing a user out or deactivating an account can revoke access and active sessions. Confirm the person and requested change before saving.',
  },
  '/permissions': {
    summary: 'Review what each permission scope allows before changing an account.',
    steps: ['Open Permissions.', 'Find the scope you need to understand.', 'Read the description and note which areas it controls.'],
    warning: 'A scope can grant access to personal, operational or system data. Grant only the minimum required access.',
  },
  '/mail': {
    summary: 'Read and manage the mailboxes available to your account.',
    steps: ['Open Mail.', 'Choose the mailbox and message you need.', 'Review the message before replying, forwarding or changing its status.'],
  },
  '/content': {
    summary: 'Review website content and the publication status of public pages.',
    steps: ['Open Content.', 'Choose the content item and review its current text, media and publication status.'],
    warning: 'Publishing makes content public. Check the copy, links and images before publishing.',
  },
  '/settings': {
    summary: 'Review the site settings available to your account.',
    steps: ['Open Site settings.', 'Choose the settings area you need.', 'Review the current value and its effect.'],
  },
  '/care/data-retention': {
    summary: 'Review the configured data retention periods and their readiness.',
    steps: ['Open Data and retention.', 'Read the retention period and status for each data group.', 'Review the recorded approval and recovery information.'],
    warning: 'Retention and purge operations can permanently remove personal records. Do not change or approve a purge without the required authority and a verified recovery plan.',
  },
  '/backups': {
    summary: 'Review backup and hosting readiness, recent results and any failed checks.',
    steps: ['Open Backups and hosting.', 'Review the latest backup status and the checks reported on the page.', 'Check whether restore verification has been recorded.'],
    warning: 'A successful upload does not prove a backup can be restored. Confirm encryption, retention and restore verification before changing backup settings or relying on a backup.',
  },
  '/care/data-requests': {
    summary: 'Review approved data requests and the status of the requested work.',
    steps: ['Open Data requests.', 'Check the identity, request scope and approval details.', 'Review the proposed action before confirming any export or deletion.'],
    warning: 'Data exports and deletion affect personal information. Verify approval, identity and scope before proceeding.',
  },
  '/app-center': {
    summary: 'Check the app version and the release information offered to the signed-in administrator.',
    steps: ['Open App Center.', 'Read the installed version and release availability shown on the panel.', 'Use only the update controls offered for this device and deployment.'],
  },
  '/guide': {
    summary: 'Find task instructions for the sections available to your account.',
    steps: ['Search by task or section name.', 'Expand a topic to read its steps and any consequential-action warning.', 'Use Open section to reach the live screen or Show me (demo) to practise with fictional records when preview access is enabled.'],
  },
  '/feedback': {
    summary: 'Review feedback forms and the responses submitted through them.',
    steps: ['Open Feedback.', 'Search for a form and review its status, question count and response count.', 'Open a form to inspect its questions, summary and responses.'],
    warning: 'Feedback responses may contain personal information. Open and export them only when required for the task.',
  },
  '/careers': {
    summary: 'Review job listings and the real editor used to maintain a vacancy.',
    steps: ['Open Careers and review the vacancy title, location, closing date, applicant count and publication state.', 'Select a vacancy to open its editor.', 'Review the department, role type, requirements, location and closing date.', 'Save a draft only after the details have been checked.'],
    warning: 'Publishing a job makes the vacancy public. Check the role details, eligibility, location, closing date and approval before publishing.',
  },
  '/applications': {
    summary: 'Review applications by recruitment stage and record an approved decision on the selected record.',
    steps: ['Open Applications and filter by the recruitment stage.', 'Select the candidate to open the full application.', 'Review the contact details, education, work experience, submitted answers and timeline.', 'Choose the approved next stage or decision, then save it and verify the updated status.'],
    warning: 'Applicant records contain personal information. Use only the information needed for recruitment and follow retention rules. Check any message, interview details or account-creation choice before saving.',
  },
  '/reports': {
    summary: 'Review the organisation reports available to your account.',
    steps: ['Open Reports.', 'Choose the report and reporting period.', 'Check the filters and scope before viewing or exporting the result.'],
  },
  '/activity': {
    summary: 'Inspect the audit activity recorded for administrative and operational changes.',
    steps: ['Open Activity.', 'Set the date range and apply the filters.', 'Review the timestamp, actor, action and affected record shown for each event.'],
    warning: 'Audit history is a control record. Do not treat it as editable source data or remove it outside the approved retention process.',
  },
  '/billing/receipts': {
    summary: 'Review the receipts associated with billing records.',
    steps: ['Open Receipts.', 'Find the receipt by its displayed reference or related invoice.', 'Review the payment date, amount and payment status before taking any follow-up action.'],
    warning: 'Do not alter a receipt to conceal or rewrite a payment. Corrections must follow the billing void and replacement process.',
  },
  '/care/flags': {
    summary: 'Review care flags that need follow-up and track their resolution state.',
    steps: ['Open Flags.', 'Use the search field to find the client or flag.', 'Open the row to inspect the recorded reason and context.', 'Use Resolve only when the issue has been checked and a clear resolution reason is available.'],
    warning: 'Resolving a flag records an operational outcome. Do not close a flag only to clear the queue.',
  },
  '/care/team': {
    summary: 'Review team availability against the scheduled visits.',
    steps: ['Open Team.', 'Review the team status and the visit assignments shown.', 'Check the visit schedule before changing a nurse assignment.'],
  },
  '/care/dashboard': {
    summary: 'Monitor live visit counts, open alerts and on-call coverage.',
    steps: ['Open Live care dashboard.', 'Review scheduled, in-progress, completed, missed and cancelled visit totals.', 'Check open and critical alerts and the on-call coverage indicator.', 'Use the shortcuts to open Schedule, Alerts or the SOS console for follow-up.'],
    warning: 'Dashboard counts are a current API snapshot, not a substitute for reviewing the underlying live case or visit record.',
  },
  '/care/executive': {
    summary: 'Review the care service totals grouped by returned visit status.',
    steps: ['Open Executive overview.', 'Check the total and completed visit counts.', 'Compare the displayed status totals and use the underlying operational screens for record-level detail.'],
  },
  '/care/map': {
    summary: 'Review the last reported positions associated with visits where location sharing is available.',
    steps: ['Open Last seen map.', 'Review the markers and their reported timestamps.', 'Use the related visit record to confirm current status before acting on a location.'],
    warning: 'A last-reported location can be delayed or unavailable. Do not treat it as a live guarantee of a person’s position.',
  },
  '/care/photos': {
    summary: 'Review visit photo records and their visibility state.',
    steps: ['Open Photo review.', 'Find the photo using its visit, client or date information.', 'Use View to inspect a permitted photo and its recorded context.', 'Use Hide only with photos:hide and a documented reason.'],
    warning: 'Photos may contain sensitive personal information. Streams are audited and short-lived; hiding a photo changes its availability.',
  },
  '/care/reports/visits': {
    summary: 'Filter care visit reports by nurse, client and reporting period.',
    steps: ['Open Care reports.', 'Set the nurse, client and date range filters needed for the report.', 'Preview the result and check the selected period before exporting.', 'Export is available only when your account has care-reports:export.'],
  },
  '/care/notifications': {
    summary: 'Review notification delivery records and identify failed or pending sends.',
    steps: ['Open Notification log.', 'Filter the delivery records using the available controls.', 'Inspect the delivery status and event detail before retrying or escalating.'],
  },
  '/care/sos/history': {
    summary: 'Review previously closed SOS cases and their recorded outcomes.',
    steps: ['Open SOS history.', 'Find the case by date or reference.', 'Open the case and check the acknowledgement, resolution outcome and notes.'],
    warning: 'Historical SOS records are part of the safety audit trail. Do not edit or remove them outside an approved correction process.',
  },
  '/care/on-call': {
    summary: 'Review the on-call roster and the contact coverage currently configured.',
    steps: ['Open On-call roster.', 'Review the named coverage periods and their configured contact details.', 'Check for gaps across the periods that require coverage.', 'Save a roster change only when you have carecfg:write and approval for the change.'],
    warning: 'A missing or outdated on-call contact can delay emergency escalation. Verify contacts before relying on the roster.',
  },
  '/care/sos-procedure': {
    summary: 'Read the organisation procedure used when handling an SOS incident.',
    steps: ['Open SOS procedure.', 'Read the current approved instructions and escalation contacts.', 'Follow the live SOS console and on-call process during an incident.'],
    warning: 'Do not replace the approved procedure with this guide. If the procedure appears incomplete, escalate it to the designated safety owner.',
  },
  '/care/settings': {
    summary: 'Review the operational care settings and their current configured values.',
    steps: ['Open Care settings.', 'Find the setting by its label or key.', 'Read its description and current value before editing.', 'Save changes only with carecfg:write and the required approval.'],
    warning: 'Care settings can change operational behaviour across the service. Check the impact and approval before saving.',
  },
  '/care/setting-catalogue': {
    summary: 'Browse the catalogue of care settings, their descriptions and supported value types.',
    steps: ['Open Setting catalogue.', 'Search for the setting key or description.', 'Review its value type, scope and current value.', 'Use Care settings to change a configured value; do not edit the catalogue as if it were an operational setting.'],
  },
  '/care/sms': {
    summary: 'Review SMS provider details and the care-SMS limits shown on the configuration screen.',
    steps: ['Open SMS settings and review the provider, sender ID, message category and enablement controls.', 'Check the daily limit, monthly care-SMS cap and test destination fields.', 'In practice, change only the fictional test destination provided by the demo fixture.', 'Save the practice values and confirm the updated fields.'],
    warning: 'SMS settings affect operational notifications. Practice mode blocks delivery and uses only an in-memory fixture. Never enter a real phone number or test delivery destination into a practice session.',
  },
  '/care/readiness': {
    summary: 'Review the care service readiness checks and any outstanding items.',
    steps: ['Open Care readiness.', 'Review each check and its reported status.', 'Open the related setting or operational area to investigate any warning.', 'Do not mark an item ready without verifying the underlying requirement.'],
  },
  '/app-releases': {
    summary: 'Review build history and the app or web versions available for a practice build.',
    steps: ['Open App releases and review the current app and web versions.', 'Choose the app and whether to prepare a web update or Android app.', 'Check the next version assigned by the server and read the release checklist.', 'Start a build only after confirming its target and rollout approval, then review the build state in Recent builds.'],
    warning: 'A release can change the software installed by staff. Practice builds are fictional in-memory records and do not start a CI or store release. In the live service, verify the build, version, rollout target and acceptance evidence before publishing.',
  },
  '/cross-app-auth': {
    summary: 'Review the master automatic sign-in setting and individual user preferences.',
    steps: ['Open Cross-app authentication.', 'Review the master switch and the effective access state.', 'Search for a user to review their preference.', 'Change the master or user switch only with system:manage and the required security approval.'],
    warning: 'Automatic sign-in changes the account handoff experience. It must never grant additional application scopes.',
  },
  '/mail/shared': {
    summary: 'Manage shared mailboxes and the users assigned to each mailbox.',
    steps: ['Open Shared mailboxes.', 'Review the mailbox address, display name and current membership.', 'Choose an authorised user for the Demo Practice Mailbox and review the access role.', 'Assign or remove a member only after confirming the mailbox owner and access approval.'],
    warning: 'Changing mailbox membership can expose historic messages. Verify the user and approval before granting access.',
  },
  '/mail/settings': {
    summary: 'Review the mail service settings and delivery configuration.',
    steps: ['Open Mail settings.', 'Review the available configuration and test information.', 'Use test-send or diagnostic controls only with an approved test destination.', 'Save a change only after checking its effect on users and mail delivery.'],
    warning: 'Mail settings can interrupt or redirect organisation communications. Check the recipient, host and authentication settings before saving.',
  },
  '/mail/clients': {
    summary: 'Review client mail access policy and the related traffic controls.',
    steps: ['Open Client control.', 'Review the current policy and any blocked user list.', 'Check the traffic summary before changing limits or access.', 'Save a policy change only with mail:settings:manage and the required approval.'],
    warning: 'A client mail policy can block or limit access. Confirm the user and operational impact before applying it.',
  },
  '/diagnostics': {
    summary: 'Run operational diagnostics and inspect service, notification and release readiness.',
    steps: ['Open Diagnostics.', 'Choose the diagnostic section related to the issue.', 'Review each check result and supporting detail.', 'Use repair or test actions only when the owner and affected system are understood.'],
    warning: 'Diagnostics may send test notifications or change device and service state. Confirm any external effects before running a test.',
  },
};



/** Extra instructions are added only when the signed-in account holds every listed write scope. */
export const ADMIN_GUIDE_SCOPED_STEPS: Record<string, readonly AdminGuideScopedSteps[]> = {
  '/care/schedule': [{ scopes: ['visits:write'], steps: ['Use the schedule controls to create or assign a visit after checking nurse availability.'] }],
  '/care/alerts': [{ scopes: ['alerts:write'], steps: ['Use Acknowledge for an open alert or Resolve to record an audited resolution note.'] }],
  '/care/sos': [{ scopes: ['alerts:write'], steps: ['Use Acknowledge SOS or Resolve only after confirming the case details and following the emergency procedure.'] }],
  '/care/timesheets': [{ scopes: ['timesheets:write'], steps: ['Use Review to approve, adjust or send a timesheet back. Record the reason where the screen asks for one.'] }],
  '/agreements': [
    { scopes: ['agreements:write'], steps: ['Use the create, edit or send actions only after checking the client and agreement details.'] },
    { scopes: ['agreements:void'], steps: ['Use Void only for an approved correction after the required authenticator verification.'] },
  ],
  '/billing': [
    { scopes: ['billing:write'], steps: ['Use Save draft to keep an invoice for later review.', 'Use Issue and lock invoice only after confirming every detail.'] },
    { scopes: ['billing:void'], steps: ['Use Void only for an eligible correction after the required authenticator verification and approval.'] },
  ],
  '/users': [{ scopes: ['users:write'], steps: ['Use Invite user or edit scopes only after the requested access has been approved. Confirm before deactivating an account or resetting access.'] }],
  '/permissions': [{ scopes: ['users:write'], steps: ['Assign only the minimum scope approved for the person and their work.'] }],
  '/content': [
    { scopes: ['content:write'], steps: ['Edit the draft content and preview it before requesting publication.'] },
    { scopes: ['content:publish'], steps: ['Use Publish only after the text, links, media and approval have been checked.'] },
  ],
  '/settings': [{ scopes: ['settings:write'], steps: ['Use Save only after checking the effect of the setting change.'] }],
  '/care/data-retention': [{ scopes: ['carecfg:write'], steps: ['Change retention settings only with the required approval and a verified recovery plan.'] }],
};
