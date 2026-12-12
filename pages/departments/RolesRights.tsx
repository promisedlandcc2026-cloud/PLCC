import React, { useMemo, useState } from 'react';
import { Check, Crown, Loader2, Lock, Pencil, Plus, RotateCcw, ShieldCheck, Trash2, Wallet, X } from 'lucide-react';
import {
  DEPT_PERMISSIONS,
  DEPT_PERMISSION_LABELS,
  DEPT_ROLES,
  DEPT_ROLE_LABELS,
  type DepartmentDetail,
  type DeptPermission,
  type DeptRole,
} from '../../lib/departments';

/**
 * Settings → Roles & rights (Dec 4 2026).
 * What each role can do in THIS department, plus roles the department adds itself.
 * Starts from the church-wide defaults; the Head always has every right.
 */

type Save = (b: Record<string, unknown>, done?: string) => Promise<void>;

/** Rights grouped the way people think about them. */
const GROUPS: { title: string; rights: DeptPermission[] }[] = [
  { title: 'Department', rights: ['profile.edit', 'workspace.customize', 'communication.post', 'audit.view'] },
  { title: 'People & activities', rights: ['members.view', 'members.manage', 'activities.plan', 'attendance.record', 'reports.submit'] },
  { title: 'Money', rights: ['requisitions.create', 'finance.view'] },
];
// Every right appears exactly once.
const GROUPED = new Set(GROUPS.flatMap((g) => g.rights));
const OTHER = DEPT_PERMISSIONS.filter((p) => !GROUPED.has(p));
if (OTHER.length) GROUPS.push({ title: 'Other', rights: OTHER });

type Col = { key: string; label: string; kind: 'built-in' | 'custom'; role?: DeptRole; customId?: string; rights: Set<DeptPermission>; locked?: boolean };

export function RolesRights({ data, onSave }: { data: DepartmentDetail; onSave: Save }) {
  const d = data.department;
  const setup = data.rolesSetup;
  const custom = data.customRoles || [];
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; label: string } | null>(null);
  const [phoneCol, setPhoneCol] = useState('MEMBER');

  const columns: Col[] = useMemo(() => {
    if (!setup) return [];
    const builtIn: Col[] = DEPT_ROLES.map((r) => ({ key: r, label: DEPT_ROLE_LABELS[r], kind: 'built-in', role: r, rights: new Set(setup.matrix[r] || []), locked: r === 'HEAD' }));
    const extra: Col[] = custom.map((c) => ({ key: c.id, label: c.label, kind: 'custom', customId: c.id, rights: new Set(c.permissions || []) }));
    return [...builtIn, ...extra];
  }, [setup, custom]);

  if (!setup) return null;
  const changedFromChurch = (role: DeptRole, p: DeptPermission) => (setup.churchMatrix[role] || []).includes(p) !== (setup.matrix[role] || []).includes(p);
  const overrideCount = setup.overrides.length;

  const run = async (key: string, body: Record<string, unknown>, done: string) => {
    setBusy(key);
    setErr('');
    try {
      await onSave(body, done);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const toggle = (col: Col, p: DeptPermission) => {
    const on = col.rights.has(p);
    const key = `${col.key}:${p}`;
    if (col.kind === 'built-in' && col.role) {
      void run(key, { action: 'dept_permission_set', deptRole: col.role, permission: p, allowed: !on }, 'Saved');
    } else if (col.customId) {
      const next = on ? [...col.rights].filter((x) => x !== p) : [...col.rights, p];
      void run(key, { action: 'role_update', roleId: col.customId, permissions: next }, 'Saved');
    }
  };

  const addRole = async () => {
    const label = newName.trim();
    if (label.length < 2) return;
    await run('add', { action: 'role_create', label, permissions: [] }, `${label} added`);
    setNewName('');
    setAdding(false);
  };

  const phoneSelected = columns.find((c) => c.key === phoneCol) || columns[columns.length - 1];

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-[0_1px_2px_rgba(13,26,20,0.04)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-black text-[#0d1a14]"><ShieldCheck size={18} className="text-[#b8862f]" /> Roles & rights</h2>
          <p className="mt-1 text-sm text-gray-500 max-w-xl">What each role can do in <b>{d.name}</b>. These start from the church-wide settings; changes here apply to this department only. The Head always has every right.</p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {overrideCount ? (
            <button type="button" disabled={Boolean(busy) || !setup.ready} onClick={() => { if (window.confirm('Go back to the church-wide rights for every built-in role?')) void run('reset', { action: 'dept_permission_reset' }, 'Back to church-wide rights'); }} className="min-h-[40px] px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 flex items-center gap-1.5 disabled:opacity-40">
              <RotateCcw size={14} aria-hidden /> Reset to church-wide
            </button>
          ) : null}
          <button type="button" disabled={!setup.ready || Boolean(busy)} onClick={() => setAdding(true)} className="min-h-[40px] px-4 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40" style={{ background: d.color }}>
            <Plus size={14} aria-hidden /> Add a role
          </button>
        </div>
      </div>

      {!setup.ready ? (
        <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>One-time setup needed.</b> Adding roles and changing rights for this department turns on after the database update is run in Supabase. Until then everyone keeps the church-wide rights shown below.
        </p>
      ) : null}

      {adding ? (
        <form onSubmit={(e) => { e.preventDefault(); void addRole(); }} className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl p-3" style={{ background: `${d.color}0d` }}>
          <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} placeholder="Role name, e.g. Coordinator" className="flex-1 min-w-[12rem] min-h-[44px] rounded-xl border border-gray-200 bg-white px-3 text-sm" aria-label="New role name" />
          <button type="submit" disabled={newName.trim().length < 2 || busy === 'add'} className="min-h-[44px] px-4 rounded-xl text-white text-sm font-bold disabled:opacity-40" style={{ background: d.color }}>{busy === 'add' ? 'Adding…' : 'Add'}</button>
          <button type="button" onClick={() => { setAdding(false); setNewName(''); }} className="min-h-[44px] px-3 rounded-xl text-sm font-bold text-gray-500">Cancel</button>
          <p className="basis-full text-xs text-gray-500">New roles start with no rights. Turn on what they need below, then give the role to people on the <b>Members</b> tab.</p>
        </form>
      ) : null}

      {err ? <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p> : null}

      {/* Computer: one grid, every role side by side */}
      <div className="mt-5 hidden lg:block overflow-x-auto">
        <table className="w-full text-sm border-separate border-spacing-0">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white px-3 pb-3 text-left text-xs font-black uppercase tracking-wider text-gray-400 min-w-[220px]">Right</th>
              {columns.map((c) => (
                <th key={c.key} className="px-2 pb-3 text-center align-bottom min-w-[96px]">
                  <ColumnHead col={c} color={d.color} busy={busy} onRename={() => setRenaming({ id: c.customId!, label: c.label })} onDelete={() => { if (window.confirm(`Delete the role "${c.label}"? People who have it keep their normal role.`)) void run(`del:${c.key}`, { action: 'role_delete', roleId: c.customId }, `${c.label} deleted`); }} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((g) => (
              <React.Fragment key={g.title}>
                <tr>
                  <td colSpan={columns.length + 1} className="px-3 pt-4 pb-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-gray-500">{g.title === 'Money' ? <Wallet size={12} aria-hidden /> : null}{g.title}</span>
                  </td>
                </tr>
                {g.rights.map((p) => (
                  <tr key={p} className="group">
                    <td className="sticky left-0 bg-white px-3 py-2.5 border-t border-gray-50 group-hover:bg-gray-50/70">
                      <span className="block font-bold text-[#0d1a14]">{DEPT_PERMISSION_LABELS[p].label}</span>
                      <span className="block text-xs text-gray-400">{DEPT_PERMISSION_LABELS[p].hint}</span>
                    </td>
                    {columns.map((c) => (
                      <td key={c.key} className="px-2 py-2.5 text-center border-t border-gray-50 group-hover:bg-gray-50/70">
                        <span className="relative inline-flex">
                          <Switch on={c.rights.has(p)} locked={Boolean(c.locked) || !setup.ready} busy={busy === `${c.key}:${p}`} color={d.color} onClick={() => toggle(c, p)} label={`${c.label}: ${DEPT_PERMISSION_LABELS[p].label}`} />
                          {c.role && changedFromChurch(c.role, p) ? <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-[#b8862f]" title="Changed for this department" aria-label="Changed for this department" /> : null}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-400"><span className="h-2 w-2 rounded-full bg-[#b8862f]" aria-hidden /> Changed for this department (different from the church-wide setting)</p>
      </div>

      {/* Phone: pick a role, then its rights */}
      <div className="mt-5 lg:hidden">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" role="tablist" aria-label="Roles">
          {columns.map((c) => {
            const on = phoneSelected?.key === c.key;
            return (
              <button key={c.key} type="button" role="tab" aria-selected={on} onClick={() => setPhoneCol(c.key)} className="shrink-0 min-h-[40px] rounded-full px-4 text-sm font-bold border transition-colors" style={on ? { background: d.color, borderColor: d.color, color: '#fff' } : { borderColor: '#e5e7eb', color: '#374151' }}>
                {c.label}
              </button>
            );
          })}
        </div>
        {phoneSelected ? (
          <div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-sm font-black text-[#0d1a14] flex items-center gap-1.5">
                {phoneSelected.locked ? <Crown size={15} className="text-[#b8862f]" aria-hidden /> : null}
                {phoneSelected.label}
                <span className="text-xs font-bold text-gray-400">· {phoneSelected.rights.size} of {DEPT_PERMISSIONS.length} rights</span>
              </p>
              {phoneSelected.kind === 'custom' ? (
                <span className="flex gap-1">
                  <button type="button" onClick={() => setRenaming({ id: phoneSelected.customId!, label: phoneSelected.label })} className="h-9 w-9 rounded-lg text-gray-500 hover:bg-gray-50 flex items-center justify-center" aria-label={`Rename ${phoneSelected.label}`}><Pencil size={15} /></button>
                  <button type="button" onClick={() => { if (window.confirm(`Delete the role "${phoneSelected.label}"? People who have it keep their normal role.`)) void run(`del:${phoneSelected.key}`, { action: 'role_delete', roleId: phoneSelected.customId }, `${phoneSelected.label} deleted`); }} className="h-9 w-9 rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600 flex items-center justify-center" aria-label={`Delete ${phoneSelected.label}`}><Trash2 size={15} /></button>
                </span>
              ) : null}
            </div>
            {phoneSelected.locked ? <p className="mt-1 text-xs text-gray-500">The Head always has every right in their department.</p> : null}
            {GROUPS.map((g) => (
              <div key={g.title} className="mt-4">
                <p className="text-[11px] font-black uppercase tracking-wider text-gray-500">{g.title}</p>
                <ul className="mt-1 divide-y divide-gray-50">
                  {g.rights.map((p) => (
                    <li key={p} className="flex items-center gap-3 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-[#0d1a14]">{DEPT_PERMISSION_LABELS[p].label}</span>
                        <span className="block text-xs text-gray-400">{DEPT_PERMISSION_LABELS[p].hint}</span>
                      </span>
                      <Switch on={phoneSelected.rights.has(p)} locked={Boolean(phoneSelected.locked) || !setup.ready} busy={busy === `${phoneSelected.key}:${p}`} color={d.color} onClick={() => toggle(phoneSelected, p)} label={`${phoneSelected.label}: ${DEPT_PERMISSION_LABELS[p].label}`} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <p className="mt-4 flex items-start gap-2 rounded-2xl bg-[#f1efe8] px-4 py-3 text-xs text-gray-600">
        <Lock size={14} className="mt-0.5 shrink-0 text-[#7a5c1e]" aria-hidden />
        <span>Pastors and the Apostle can always see everything here, including money. Money still moves only through Finance and Pastor approval. Every change is kept in the Audit trail.</span>
      </p>

      {renaming ? (
        <div className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-black/40 p-4" role="dialog" aria-modal aria-label="Rename role">
          <form
            onSubmit={(e) => { e.preventDefault(); void run('rename', { action: 'role_update', roleId: renaming.id, label: renaming.label.trim() }, 'Renamed').then(() => setRenaming(null)); }}
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-[#0d1a14]">Rename role</h3>
              <button type="button" onClick={() => setRenaming(null)} className="h-9 w-9 rounded-lg text-gray-400 hover:bg-gray-50 flex items-center justify-center" aria-label="Close"><X size={18} /></button>
            </div>
            <input autoFocus value={renaming.label} onChange={(e) => setRenaming({ ...renaming, label: e.target.value })} maxLength={40} className="mt-3 w-full min-h-[48px] rounded-xl border border-gray-200 px-3 text-base" aria-label="Role name" />
            <button type="submit" disabled={renaming.label.trim().length < 2 || busy === 'rename'} className="mt-4 w-full min-h-[46px] rounded-xl text-white text-sm font-bold disabled:opacity-40" style={{ background: d.color }}>{busy === 'rename' ? 'Saving…' : 'Save'}</button>
          </form>
        </div>
      ) : null}
    </section>
  );
}

function ColumnHead({ col, color, busy, onRename, onDelete }: { col: Col; color: string; busy: string; onRename: () => void; onDelete: () => void }) {
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <span className="flex items-center gap-1 text-xs font-black text-[#0d1a14]">
        {col.locked ? <Crown size={12} className="text-[#b8862f]" aria-hidden /> : null}
        {col.label}
      </span>
      {col.kind === 'custom' ? (
        <span className="flex items-center gap-0.5">
          <span className="rounded-full px-1.5 py-px text-[9px] font-black uppercase tracking-wide" style={{ background: `${color}14`, color }}>Custom</span>
          <button type="button" onClick={onRename} className="h-6 w-6 rounded text-gray-400 hover:text-gray-700 flex items-center justify-center" aria-label={`Rename ${col.label}`}><Pencil size={11} /></button>
          <button type="button" disabled={busy === `del:${col.key}`} onClick={onDelete} className="h-6 w-6 rounded text-gray-400 hover:text-red-600 flex items-center justify-center" aria-label={`Delete ${col.label}`}><Trash2 size={11} /></button>
        </span>
      ) : (
        <span className="text-[9px] font-bold uppercase tracking-wide text-gray-300">{col.locked ? 'All rights' : 'Built-in'}</span>
      )}
    </span>
  );
}

function Switch({ on, locked, busy, color, onClick, label }: { on: boolean; locked: boolean; busy: boolean; color: string; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={locked || busy}
      onClick={onClick}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      style={{ background: on ? color : '#e5e7eb' }}
    >
      <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`}>
        {busy ? <Loader2 size={12} className="animate-spin text-gray-400" /> : on ? <Check size={12} style={{ color }} /> : null}
      </span>
    </button>
  );
}
