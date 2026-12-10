/** Smoke test for the department Overview sidebar rules (Dec 10 2026). Run: npm run test:department-sidebar */
import assert from 'node:assert/strict';
import { canSeeWidget, cleanSidebar, sidebarForViewer } from '../api/_utils/departments/sidebar';
import { SIDEBAR_TEMPLATES, effectiveSidebar, starterTemplate } from '../lib/departmentSidebar';

// Every starter layout must pass the server's strict check, so "Save" works first time.
for (const t of SIDEBAR_TEMPLATES) assert.deepEqual(cleanSidebar(t.build(), true), t.build(), `template ${t.key}`);

assert.equal(starterTemplate('Intercession').key, 'prayer');
assert.equal(starterTemplate('Praise & Worship').key, 'worship');
assert.equal(starterTemplate('Children Ministry').key, 'children');
assert.equal(starterTemplate('Ushering').key, 'service');
assert.equal(starterTemplate('Finance and Treasury').key, 'standard');
assert.equal(effectiveSidebar(null, 'Intercession').isStarter, true);
assert.equal(effectiveSidebar([], 'Intercession').isStarter, false);

// Strict validation.
assert.equal(cleanSidebar([{ id: 'a', type: 'nope', visibility: 'everyone' }]), null);
assert.equal(cleanSidebar([{ id: 'a', type: 'coming_up', visibility: 'everyone' }, { id: 'b', type: 'coming_up', visibility: 'everyone' }]), null, 'built-ins once only');
assert.equal(cleanSidebar([{ id: 'a', type: 'note', visibility: 'everyone' }, { id: 'a', type: 'note', visibility: 'everyone' }]), null, 'ids unique');
assert.equal(cleanSidebar([{ id: 'a', type: 'quick_links', visibility: 'everyone', links: [{ label: 'x', url: 'javascript:alert(1)' }] }]), null, 'no script links');
assert.equal(cleanSidebar([{ id: 'a', type: 'note', visibility: 'everyone', text: 'x'.repeat(1001) }]), null);
assert.ok(cleanSidebar([{ id: 'n1', type: 'note', visibility: 'leaders', text: 'Hi' }, { id: 'n2', type: 'note', visibility: 'members' }]));

// Lenient read drops junk instead of failing.
assert.deepEqual(cleanSidebar([{ id: 'a', type: 'nope' }, { id: 'b', type: 'leadership', visibility: 'everyone' }], false), [{ id: 'b', type: 'leadership', visibility: 'everyone' }]);

// Who sees what.
const saved = cleanSidebar([
  { id: 'all', type: 'note', visibility: 'everyone', text: 'a' },
  { id: 'mem', type: 'note', visibility: 'members', text: 'b' },
  { id: 'lead', type: 'note', visibility: 'leaders', text: 'c' },
  { id: 'off', type: 'note', visibility: 'everyone', hidden: true, text: 'd' },
])!;
const ids = (v: { canEdit: boolean; isMember: boolean; isLeader: boolean }) => sidebarForViewer(saved, v)!.map((w) => w.id);
assert.deepEqual(ids({ canEdit: false, isMember: false, isLeader: false }), ['all']);
assert.deepEqual(ids({ canEdit: false, isMember: true, isLeader: false }), ['all', 'mem']);
assert.deepEqual(ids({ canEdit: false, isMember: true, isLeader: true }), ['all', 'mem', 'lead']);
assert.deepEqual(ids({ canEdit: true, isMember: false, isLeader: false }), ['all', 'mem', 'lead', 'off']);
assert.equal(canSeeWidget({ visibility: 'members', hidden: false }, { canEdit: false, isMember: false, isLeader: true }), true, 'oversight sees member widgets');

console.log('department sidebar smoke: ok');
