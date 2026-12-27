# Sign-in protection

## Phase 1: browser check and tighter app limit

- Browser sign-in (`/auth/login`) can require Cloudflare Turnstile.
- App sign-in (`/auth/native/login`) allows 10 tries per 15 minutes per network.
- Known gap: a script can skip Turnstile by calling the app route. The limit and account lockout cover it.

Turn it on in this order:

1. In Cloudflare, add the admin and nurse web hostnames to the Turnstile widget.
2. Set `VITE_TURNSTILE_SITE_KEY` where each web app is built, then deploy both.
3. Check that the widget shows and sign-in works in both.
4. Set `NEST_TURNSTILE_SECRET` (if not already set) and `NEST_LOGIN_TURNSTILE=true` on the backend.

To switch it off, for example if Cloudflare is unreachable, set `NEST_LOGIN_TURNSTILE=false` and restart.

## Phase 2: trusted devices (built, off by default)

- The first two app installs and the first two browsers an account uses sign in with the password alone.
- A third app or browser, or one the owner removed, needs a 6-digit code sent by email, and by SMS if the account has a number. It lasts 10 minutes and allows 5 tries.
- The owner lists and removes their own devices on the profile screen. Removing one signs it out and does not reopen a free place.
- The admin app, the nurse app and each browser count as separate devices. Switching apps through the in-app handoff needs no code.
- Test accounts are exempt.

Turn it on in this order:

1. Deploy the backend (migration 0023 runs).
2. Publish both web apps and both Android apps, and raise the minimum build once staff have updated.
3. Check that email or SMS really arrives (not the console provider).
4. Set `NEST_LOGIN_DEVICE_APPROVAL=true` and restart.

To switch it off, set it to `false` and restart. Devices already signed in are not asked again.
