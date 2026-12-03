// Dec 3, 2026: Canaan switches update Ka Link badges and rights live. Run: node --test scripts/ka-link-live-badges-smoke.mjs
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const voice = readFileSync(new URL('../api/_utils/livekitVoice.ts', import.meta.url), 'utf8');
const core = readFileSync(new URL('../api/_utils/core.ts', import.meta.url), 'utf8');

describe('Ka Link live badges', () => {
  it('updates name tags in live calls and grants the mic (never revokes it)', () => {
    const fn = voice.slice(voice.indexOf('export async function refreshKaLinkParticipantLabels'));
    assert.match(fn, /'plcc\.role': labels\.moderator \? 'moderator' : 'member'/);
    assert.match(fn, /'plcc\.team': labels\.team \|\| ''/);
    assert.match(fn, /setMicrophonePublishAllowed\(svc, room\.name, identity, here as any, true\)/);
    assert.doesNotMatch(fn, /setMicrophonePublishAllowed\([^)]*false\)/);
  });
  it('the Mod switch and Ka Link team switches both refresh live calls', () => {
    assert.match(core, /change\.right === 'ka_link_moderator'\) await refreshLiveKaLinkBadge\(change\.userId\)/);
    assert.match(core, /await refreshLiveKaLinkBadge\(targetUserId\)[\s\S]{0,400}Ka Link team member added/);
  });
});
