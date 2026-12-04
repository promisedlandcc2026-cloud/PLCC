# PLCC Canaan — setup notes

PLCC Canaan is the Promised Land Christian Center copy of AWC Canaan. It is a **fully separate deployment**:
its own Supabase project, its own Vercel project, its own keys. Nothing here talks to AWC.

## What was rebranded (Nov 2026)
- Name: Anointed Worship Center → Promised Land Christian Center, "AWC …" → "PLCC …", AWC ONE → **PLCC ONE**
- Pastors: Pastor Grace & Kennedy Hiire (birthday-card signature, sermon speaker default, courtesy titles)
- Colors: burgundy/gold → PLCC forest green `#1d372c` / `#16251f` and warm gold `#C9A35A` / `#E4C98F`
- Fonts: Fraunces (headings) + Manrope (body), same as the PLCC website
- Logos/icons: PLCC sunrise mark, new PLCC ONE seal + wordmark (file names kept as `awc-*` so code paths still work)
- Address: Kira-Kitukutwe Trading Center, Wakiso District, Uganda; time zone `Africa/Kampala`
- Links (official, Dec 2026): PLCC ONE/Canaan one.plccone.org · Ka Link kalink.plccone.org · Tribes tribes.plccone.org · Firstfruits give.plccone.org · website www.plccone.org (plccone.org → www). Old `.vercel.app` addresses stay attached and keep working. Overflow stays on plcc-sanctum.onrender.com.

## Still AWC-shaped (to decide)
- Phone sign-in assumes US numbers (`normalizeUsPhone`); PLCC members use +256
- Money shows in US dollars; PLCC would use UGX
- Giving connects to Stripe/Zelle/Cash App/Venmo via AWC Tithe + DCB; PLCC giving provider still undecided (Flutterwave?)
- Env var names still start with `AWC_` (internal only, not shown to members)
- "First Lady" role name kept; rename if PLCC prefers another title
- Share flyers in `public/images/share/` are AWC event images

## Deploy checklist
1. New Supabase project for PLCC → copy the AWC schema only (no data)
2. New Vercel project from this repo, env vars below
3. Resend: verify a PLCC sending domain, set the from-address in `api/_utils/emailFrom.ts`
4. Daily.co / LiveKit: PLCC's own account for Live Huddle
5. New VAPID keys for phone alerts: `npx web-push generate-vapid-keys`

### Env vars
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
# Suite addresses (api/_utils/plccOrigins.ts). Unset = old .vercel.app address.
VITE_APP_URL=https://one.plccone.org
VITE_CHAT_ORIGIN=https://kalink.plccone.org
VITE_CONNECT_ORIGIN=https://tribes.plccone.org
VITE_TITHE_URL=https://give.plccone.org
VITE_SITE_ORIGIN=https://www.plccone.org
# Leave unset (or set to the new address) so code emails return to the address the member used.
# VITE_AUTH_REDIRECT_URL=
# Older names; if set they win over the VITE_ values above, so update or remove them.
# VAULT_PUBLIC_ORIGIN=https://one.plccone.org
# CONNECT_PUBLIC_ORIGIN=https://tribes.plccone.org
RESEND_API_KEY=
REPORT_NOTIFY_EMAILS=   # comma-separated inbox(es) for Report a problem + content reports
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:admin@plcc.church
CRON_SECRET=
CHAT_REALTIME_SECRET=
```
Leave the `AWC_DCB_*`, `AWC_TITHE_*` and Twilio vars empty until PLCC's giving and SMS are set up.
