# Sign-in protection

## Phase 1: browser check and tighter app limit

- Browser sign-in (`/auth/login`) can require Cloudflare Turnstile.
- App sign-in (`/auth/native/login`) allows 10 tries per 15 minutes per network.
- Known gap: a script can skip Turnstile by calling the app route. The limit and account lockout cover it.

Turn it on in this order:

1. In Cloudflare, add the admin and nurse web hostnames to the Turnstile widget.
2. Set `VITE_TURNSTILE_SITE_KEY` where each web app is built, then deploy both.
3. Check that the widget shows and sign-in works in both.
4. Set `TURNSTILE_SECRET` (if not already set) and `LOGIN_TURNSTILE=true` on the backend.

To switch it off, for example if Cloudflare is unreachable, set `LOGIN_TURNSTILE=false` and restart.

## Phase 2: approved devices (planned, not built)

Goal: a correct password on an unknown phone is not enough.

### Stage 2.1: decide the rules
- Who approves a phone, and which scope allows it.
- How the first superadmin phone is approved (one-time SMS code is the suggestion).
- What happens after a reinstall or a lost phone, and how many phones one person may have.
- Done when the answers are written here.

### Stage 2.2: record devices, block nothing
- The app makes a random key on first run and keeps it in secure storage (`capacitor-secure-storage-plugin`). No shared secret goes in the APK.
- The server stores only a hash of it, with user, platform, label, status and last seen.
- Done when sign-ins from updated apps show up as devices.

### Stage 2.3: admin screen
- List devices per person. Approve and revoke. Write both to the audit log.
- Revoking ends that device's sessions.
- Done when an admin can approve and revoke a test phone.

### Stage 2.4: app screens
- Show "waiting for approval" and the one-time code step.
- Publish both apps and raise the minimum build once staff have updated.
- Done when a pending phone gets a clear message on both apps.

### Stage 2.5: enforce
- Add a `LOGIN_DEVICE_APPROVAL` setting, off by default. Approve phones already in use first.
- Apply it to every route that can start an app session: password login, `/auth/handoff/redeem`, set password and accept invite. Check refresh too.
- Test with one account, then everyone.
- Done when an unknown device is refused on each of those routes.

### Stage 2.6: recovery
- Document the lost phone and reinstall steps for admins.
- Keep the setting as the emergency off switch.
