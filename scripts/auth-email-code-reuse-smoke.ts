/**
 * Dec 3 2026: repeat taps must not cancel a code that's on its way.
 * Checks the server reuses a code sent in the last 90s and turns Supabase's
 * per-person 429 into "already sent", and the app goes to the code screen.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const core = readFileSync('api/_utils/core.ts', 'utf8');
const otp = readFileSync('lib/authOtp.ts', 'utf8');
const portal = readFileSync('pages/auth/LoginPortal.tsx', 'utf8');

assert.match(core, /const CODE_REUSE_WINDOW_MS = 90_000;/);
assert.match(core, /recovery_sent_at, u\.confirmation_sent_at/);
assert.match(core, /alreadySent: true, sentAt:/);
assert.match(core, /upstream\.status === 429 && \/over_email_send_rate_limit/);
assert.match(otp, /alreadySent: json\?\.alreadySent === true/);
assert.match(portal, /if \(sent\.alreadySent\) \{[\s\S]{0,200}setStage\('otp'\)/);
assert.match(portal, /startSecs=\{method === 'email' \? resendWait : 60\}/);
// Dec 4 2026: direct-to-Supabase code sign-ins still get their verified proof (only code sessions).
const app = readFileSync('App.tsx', 'utf8');
assert.match(core, /if \(action === 'record-proof'\)/);
assert.match(core, /m === 'otp' \|\| m === 'magiclink'/);
assert.match(app, /<RecordCodeProofOnce \/>/);
console.log('auth email code reuse smoke: ok');
