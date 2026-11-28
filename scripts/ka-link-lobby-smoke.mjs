// Nov 28: Ka Link lobby for visitors outside PLCC. Run: npx tsx scripts/ka-link-lobby-smoke.mjs
import assert from 'node:assert/strict';
import { jwtDecode } from './_jwt-peek.mjs';
const mod = await import('../api/_utils/kaLinkLobby.ts');
const L = mod.signLobbyInvite ? mod : mod.default;

const CH = '3f2a1c4e-0000-4000-8000-00000000abcd';
const OTHER = '3f2a1c4e-0000-4000-8000-00000000ffff';
const S = 'test-secret-value';
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n += 1; console.log('  OK:', m); };

const { invite } = L.signLobbyInvite(S, CH, 1_000);
ok(L.verifyLobbyInvite(S, CH, invite, 2_000) === 'ok', 'invite works for its room');
ok(L.verifyLobbyInvite(S, OTHER, invite, 2_000) === 'invalid', 'invite does not open another room');
ok(L.verifyLobbyInvite('other-secret', CH, invite, 2_000) === 'invalid', 'forged invite rejected');
ok(L.verifyLobbyInvite(S, CH, invite, 1_000 + L.LOBBY_INVITE_TTL_MS + 1) === 'expired', 'invite expires after 24 hours');
ok(L.verifyLobbyInvite(S, CH, invite.replace(/.$/, invite.endsWith('A') ? 'B' : 'A'), 2_000) === 'invalid', 'tampered invite rejected');

const good = L.parseLobbyJoin({ channelId: CH, invite, name: '  Mary   K <b>', phone: '+256 776 410 453' });
ok(good.ok && good.name === 'Mary K b' && good.phone === '+256776410453', 'name and phone cleaned');
ok(!L.parseLobbyJoin({ channelId: CH, invite, name: 'M', phone: '0776410453' }).ok, 'name required');
ok(!L.parseLobbyJoin({ channelId: CH, invite, name: 'Mary', phone: '123' }).ok, 'phone required');
ok(!L.parseLobbyJoin({ channelId: 'x', invite, name: 'Mary', phone: '0776410453' }).ok, 'bad room id rejected');

const sec = L.newLobbySecret();
const h = L.hashLobbySecret(sec);
ok(L.lobbySecretMatches(sec, h) && !L.lobbySecretMatches(sec + 'x', h) && !L.lobbySecretMatches('', h), 'request secret checked by hash');
ok(!h.includes(sec), 'secret itself is not stored');

const now = Date.parse('2026-11-30T18:00:00Z');
const rows = [
  { id: 'b', status: 'waiting', created_at: '2026-11-30T17:58:00Z', last_seen_at: '2026-11-30T17:59:40Z' },
  { id: 'a', status: 'waiting', created_at: '2026-11-30T17:50:00Z', last_seen_at: '2026-11-30T17:59:00Z' },
  { id: 'gone', status: 'waiting', created_at: '2026-11-30T17:00:00Z', last_seen_at: '2026-11-30T17:40:00Z' },
  { id: 'in', status: 'admitted', created_at: '2026-11-30T17:55:00Z', last_seen_at: '2026-11-30T17:59:00Z' },
];
ok(L.activeWaiting(rows, now).map((r) => r.id).join() === 'a,b', 'moderators see live waiting visitors, oldest first');

ok(L.isKaLinkGuestIdentity(L.guestIdentityFor('1234abcd-0000-4000-8000-000000000000')), 'visitor identities are marked guest-');
ok(!L.isKaLinkGuestIdentity('9ef7b400-7092-40a0-8ad2-d1dabfac2e81'), 'member ids are not visitors');

const pass = await L.mintGuestToken({ url: 'wss://x', apiKey: 'k', apiSecret: 's'.repeat(32) }, CH, '1234abcd-0000-4000-8000-000000000000', 'Mary');
const claims = jwtDecode(pass.token);
ok(claims.video.canPublish === false, 'visitor joins without the mic');
ok(claims.video.canPublishData === true && claims.video.canUpdateOwnMetadata === true, 'visitor can raise a hand');
ok(claims.video.roomAdmin === false, 'visitor is never a room admin');
ok(claims.name === 'Mary (Visitor)' && claims.attributes['plcc.guest'] === '1', 'shown as a visitor');

const src = (await import('node:fs')).readFileSync(new URL('../api/_utils/livekitVoice.ts', import.meta.url), 'utf8');
ok(/!locked && identity\.startsWith\('guest-'\)\) continue/.test(src), 'unlocking mics skips visitors');
ok(/identity\.startsWith\('guest-'\)\) continue; \/\/ visitors/.test(src), 'unmute-all skips visitors');
console.log(`ka-link-lobby-smoke: ${n} passed`);
// Nov 28 evening: locking mics no longer takes the mic from Super Admins / Pastors in the room.
{
  const src2 = (await import('node:fs')).readFileSync(new URL('../api/_utils/livekitVoice.ts', import.meta.url), 'utf8');
  assert.ok(/if \(locked && String\(\(p as any\)\?\.attributes\?\.\['plcc\.role'\] \|\| ''\) === 'moderator'\) continue;/.test(src2), 'joined moderators keep their mic when mics are locked');
  console.log('  OK: joined moderators keep their mic when mics are locked');
}
{
  const core = (await import('node:fs')).readFileSync(new URL('../api/_utils/core.ts', import.meta.url), 'utf8');
  assert.ok(/stageAction === 'allow-mic'\) \{\s*await sendHuddleConductNotice\(lk, cid, targetIdentity, \{ t: 'ask-unmute' \}\)/.test(core), 'Let them speak shows the Unmute prompt on their screen');
  console.log('  OK: Let them speak shows the Unmute prompt on their screen');
}
