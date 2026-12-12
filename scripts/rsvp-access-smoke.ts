/** Smoke test for Event RSVPs → Manage Access (Dec 12 2026). Run: npm run test:rsvp-access */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { isRsvpAccessLevel, rsvpViewerRights } from '../api/_utils/rsvpAccess';

assert.equal(isRsvpAccessLevel('view'), true);
assert.equal(isRsvpAccessLevel('manage'), true);
assert.equal(isRsvpAccessLevel('admin'), false);

const sa = rsvpViewerRights({ role: 'SUPER_ADMIN', isLeader: true, grant: null });
assert.deepEqual([sa.canView, sa.canManage, sa.canManageAccess], [true, true, true]);
const leader = rsvpViewerRights({ role: 'PASTOR', isLeader: true, grant: null });
assert.deepEqual([leader.canView, leader.canManage, leader.canManageAccess], [true, false, false]);
const member = rsvpViewerRights({ role: 'MEMBER', isLeader: false, grant: null });
assert.equal(member.canView, false, 'members without a grant see nothing');
const viewer = rsvpViewerRights({ role: 'MEMBER', isLeader: false, grant: 'view' });
assert.deepEqual([viewer.canView, viewer.canManage], [true, false]);
const manager = rsvpViewerRights({ role: 'USHER', isLeader: false, grant: 'manage' });
assert.deepEqual([manager.canView, manager.canManage, manager.canManageAccess], [true, true, false]);

const core = readFileSync('api/_utils/core.ts', 'utf8');
assert.ok(/subResource === 'rsvp-access'/.test(core), 'access endpoint');
assert.ok(/Only Super Admin can manage RSVP access/.test(core), 'only Super Admin changes access');
assert.ok(/viewerAccess: viewerRights/.test(core), 'list tells the page what the viewer may do');
assert.ok(/loadRsvpGrantForRegistration\(supabaseAdmin, req\.body\?\.id, user\.id\)\) !== 'manage'/.test(core), 'PATCH honours Manage');
assert.ok(/!== 'manage'\s*\) \{\s*return res\.status\(403\)\.json\(\{ ok: false, error: 'Only Super Admin or people with Manage access can add RSVPs'/.test(core), 'Add honours Manage');
// Whole-RSVP archive / delete stay Super Admin only.
assert.ok(/Only Super Admin can archive or restore an RSVP/.test(core));
assert.ok(/Only Super Admin can delete an RSVP'/.test(core));

const page = readFileSync('pages/events/CookoutRsvps.tsx', 'utf8');
assert.ok(/data-testid="rsvp-manage-access"/.test(page), 'Manage Access button');
assert.ok(/<RsvpAccessDialog/.test(page));
assert.ok(/\{isSuperAdmin && \(\s*<>\s*<div className="my-1 border-t/.test(page), 'archive/delete menu is Super Admin only');
assert.ok(existsSync('supabase/migrations/event_rsvp_access.sql'));
console.log('rsvp-access smoke: ok');
