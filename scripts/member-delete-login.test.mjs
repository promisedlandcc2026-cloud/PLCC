import { test } from 'node:test';
import assert from 'node:assert/strict';
// api/ is CommonJS, so load it as a module object.
const mod = await import('../api/_utils/removeLoginAccount.ts');
const { loginRemovalProblem, removeLoginAccount } = mod.loginRemovalProblem ? mod : mod.default;

const fakeAdmin = ({ authDeleteFails = false, rowDeleteFails = false } = {}) => {
  const calls = [];
  const table = (name) => ({
    delete: () => ({ eq: (c, v) => { calls.push(['delete', name, v]); return Promise.resolve(name === 'users' && rowDeleteFails ? { error: { code: '23503' } } : { error: null }); } }),
    update: (row) => ({ eq: (c, v) => { calls.push(['update', name, row]); return Promise.resolve({ error: null }); } }),
  });
  return {
    calls,
    from: table,
    auth: { admin: {
      deleteUser: async (id) => { calls.push(['authDelete', id]); return authDeleteFails ? { error: { message: 'fk' } } : { error: null }; },
      updateUserById: async (id, attrs) => { calls.push(['authBan', attrs.ban_duration]); return { error: null }; },
    } },
  };
};

test('protects self, Super Admins and staff', () => {
  const m = { id: 'u1', name: 'A', email: 'a@x.com', role: 'MEMBER' };
  assert.match(loginRemovalProblem(m, 'u1', 'SUPER_ADMIN'), /own account/);
  assert.match(loginRemovalProblem({ ...m, role: 'SUPER_ADMIN' }, 'me', 'SUPER_ADMIN'), /Super Admin/);
  assert.match(loginRemovalProblem({ ...m, role: 'ADMIN' }, 'me', 'PASTOR'), /Only a Super Admin/);
  assert.equal(loginRemovalProblem({ ...m, role: 'ADMIN' }, 'me', 'SUPER_ADMIN'), null);
  assert.equal(loginRemovalProblem(m, 'me', 'ADMIN'), null);
});
test('fully deletes when nothing blocks it', async () => {
  const a = fakeAdmin();
  assert.equal(await removeLoginAccount(a, '11111111-2222-3333-4444-555555555555'), 'deleted');
  assert.ok(a.calls.some((c) => c[0] === 'authDelete'));
});
test('closes (bans + hides) when old records block the delete', async () => {
  const a = fakeAdmin({ authDeleteFails: true });
  assert.equal(await removeLoginAccount(a, '11111111-2222-3333-4444-555555555555'), 'closed');
  assert.ok(a.calls.some((c) => c[0] === 'authBan'));
  const upd = a.calls.find((c) => c[0] === 'update' && c[1] === 'users');
  assert.match(upd[2].email, /^orphaned\+.*@awc-vault\.local$/);
});
