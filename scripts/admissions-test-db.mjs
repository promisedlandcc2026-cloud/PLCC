/** A real Postgres (PGlite) with the real admissions migrations, behind the few supabase-js calls the handler uses. */
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS = [
  '20261201060000_signup_contact_verification.sql', '20261215010000_admission_profile_photo.sql',
  '20261215020000_allow_admissions_before_profile_submission.sql', '20261217010000_member_admissions_center.sql',
];

export async function createAdmissionsDb({ center = true } = {}) {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE TABLE public.users(id uuid PRIMARY KEY, name text, role text DEFAULT 'PENDING', email text, phone text, avatar_url text,
      notification_prefs jsonb, created_at timestamptz DEFAULT now());
    CREATE TABLE public.members(id uuid PRIMARY KEY, status text);
    CREATE TABLE public.plcc_rights(user_id uuid); CREATE TABLE public.ka_link_team(user_id uuid); CREATE TABLE public.user_member_links(user_id uuid, member_id uuid);
    GRANT USAGE ON SCHEMA public TO service_role, authenticated; GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role, authenticated;`);
  for (const file of center ? MIGRATIONS : MIGRATIONS.slice(0, 3)) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'));
  }
  await db.exec('GRANT ALL ON public.users, public.signup_contact_verifications TO service_role;');
  // The handler runs as the server role, exactly as in production.
  const run = async (sql, params) => {
    try {
      const { rows } = await db.transaction(async (tx) => { await tx.exec('SET LOCAL ROLE service_role'); return tx.query(sql, params); });
      return { data: JSON.parse(JSON.stringify(rows)), error: null };
    } catch (error) { return { data: null, error: { code: error.code, message: error.message } }; }
  };
  const from = (table) => {
    const q = { verb: 'select', cols: '*', where: [], params: [], order: [], limit: '', single: false };
    const bind = (value) => `$${q.params.push(value !== null && typeof value === 'object' && !Array.isArray(value) ? JSON.stringify(value) : value)}`;
    const build = () => {
      const where = q.where.length ? ` WHERE ${q.where.join(' AND ')}` : '';
      if (q.verb === 'update') return `UPDATE ${table} SET ${q.set}${where} RETURNING ${q.cols}`;
      if (q.verb === 'delete') return `DELETE FROM ${table}${where} RETURNING *`;
      if (q.verb === 'upsert') return `INSERT INTO ${table} ${q.insert} RETURNING *`;
      return `SELECT ${q.cols} FROM ${table}${where}${q.order.length ? ` ORDER BY ${q.order.join(',')}` : ''}${q.limit}`;
    };
    const api = {
      select: (cols) => (q.cols = cols, api),
      update: (row) => (q.verb = 'update', q.set = Object.entries(row).map(([k, v]) => `${k}=${bind(v)}`).join(','), api),
      delete: () => (q.verb = 'delete', api),
      upsert: (row, { onConflict }) => {
        q.verb = 'upsert';
        const keys = Object.keys(row);
        q.insert = `(${keys.join(',')}) VALUES (${keys.map((k) => bind(row[k])).join(',')}) ON CONFLICT (${onConflict}) DO UPDATE SET ${keys.map((k) => `${k}=excluded.${k}`).join(',')}`;
        return api;
      },
      eq: (k, v) => (q.where.push(`${k}=${bind(v)}`), api),
      lt: (k, v) => (q.where.push(`${k}<${bind(v)}`), api),
      in: (k, v) => (q.where.push(`${k}=ANY(${bind(v)}::uuid[])`), api),
      not: (k) => (q.where.push(`${k} IS NOT NULL`), api),
      order: (k, o) => (q.order.push(`${k}${o?.ascending === false ? ' DESC' : ''}`), api),
      limit: (n) => (q.limit = ` LIMIT ${n}`, api),
      range: (a, b) => (q.limit = ` LIMIT ${b - a + 1} OFFSET ${a}`, api),
      maybeSingle: () => (q.single = true, api),
      then: (ok, fail) => run(build(), q.params).then((r) => (q.single && !r.error ? { data: r.data[0] || null, error: null } : r)).then(ok, fail),
    };
    return api;
  };
  const banned = new Set();
  const admin = {
    from, failBan: false,
    rpc: async (name, args) => {
      const keys = Object.keys(args);
      const result = await run(`SELECT ${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(',')}) AS value`, Object.values(args));
      if (result.error) return result;
      const values = result.data.map((r) => r.value);
      return { data: name.startsWith('claim') ? values : values[0], error: null };
    },
    auth: { admin: {
      updateUserById: async (id, { ban_duration }) => {
        if (admin.failBan) return { error: { status: 500, message: 'down' } };
        if (ban_duration === 'none') banned.delete(id); else banned.add(id);
        return { error: null };
      },
      deleteUser: async (id) => { await db.query('DELETE FROM auth.users WHERE id=$1', [id]); return { error: null }; },
    } },
    storage: { from: () => ({ remove: async () => ({}) }) },
  };
  let n = 0;
  const add = async ({ name, email = null, phone = null, role = 'PENDING', verified = false, photo = null, waived = false, required = true, photoReason = null, daysAgo = 1 }) => {
    const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    await db.query('INSERT INTO auth.users VALUES ($1)', [id]);
    await db.query(`INSERT INTO users(id,name,email,phone,role,admission_photo_required,admission_photo_url,admission_photo_waived,admission_photo_reason,created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now()-make_interval(days=>$10))`, [id, name, email, phone, role, required, photo, waived, photoReason, daysAgo]);
    await db.query(`INSERT INTO members VALUES ($1,$2)`, [id, role === 'PENDING' ? 'Visitor' : 'Active']);
    if (verified) await db.query('INSERT INTO signup_contact_verifications(user_id,method,contact) VALUES ($1,$2,$3)', [id, email ? 'email' : 'phone', email || phone]);
    return id;
  };
  return { db, admin, add, banned };
}
