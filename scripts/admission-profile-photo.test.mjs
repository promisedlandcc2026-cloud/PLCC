import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('admissions require verification and a photo or exception, and staff can admit before submission', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE TABLE public.users(id uuid PRIMARY KEY, role text DEFAULT 'PENDING', email text, phone text,
        avatar_url text, notification_prefs jsonb);
      GRANT SELECT, UPDATE, INSERT ON public.users TO authenticated;
      INSERT INTO public.users VALUES ('00000000-0000-0000-0000-000000000001','MEMBER','existing@example.test',NULL,NULL,NULL);
    `);
    for (const file of ['20261201060000_signup_contact_verification.sql','20261215010000_admission_profile_photo.sql']) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${file}`,import.meta.url),'utf8'));
    }
    assert.equal((await db.query('SELECT admission_photo_required FROM users')).rows[0].admission_photo_required,false);
    const newId='00000000-0000-0000-0000-000000000002';
    await db.query('INSERT INTO auth.users VALUES ($1)',[newId]);
    await db.query("INSERT INTO users(id,email) VALUES ($1,'new@example.test')",[newId]);
    const submit = `UPDATE users SET notification_prefs='{"onboarding":{"completedAt":"now"}}' WHERE id=$1`;
    const admit = "UPDATE users SET role='MEMBER' WHERE id=$1";
    await assert.rejects(db.query(submit,[newId]),/Verification needed/);
    await db.query("INSERT INTO signup_contact_verifications(user_id,method,contact) VALUES ($1,'email','new@example.test')",[newId]);
    await assert.rejects(db.query(submit,[newId]),/Add a profile photo/);
    await db.exec('SET ROLE authenticated');
    try {
      await assert.rejects(db.query("UPDATE users SET admission_photo_waived=true WHERE id=$1",[newId]),{code:'42501'});
    } finally { await db.exec('RESET ROLE'); }
    await db.query("UPDATE users SET admission_photo_url='https://example.test/photo.jpg' WHERE id=$1",[newId]);
    await assert.rejects(db.query(admit,[newId]),/Complete the applicant profile/);
    await db.query(submit,[newId]);
    await db.query("UPDATE users SET admission_photo_reason='Please show your face' WHERE id=$1",[newId]);
    await assert.rejects(db.query(admit,[newId]),/Add a profile photo/);
    await db.query("UPDATE users SET admission_photo_waived=true,admission_photo_reason=NULL WHERE id=$1",[newId]);
    await db.query(admit,[newId]);
    assert.deepEqual((await db.query('SELECT role, avatar_url FROM users WHERE id=$1',[newId])).rows[0],
      {role:'MEMBER',avatar_url:null});
    const second='00000000-0000-0000-0000-000000000003';
    await db.query('INSERT INTO auth.users VALUES ($1)',[second]);
    await db.query("INSERT INTO users(id,email,admission_photo_url) VALUES ($1,'second@example.test','https://example.test/photo.jpg')",[second]);
    await db.query("INSERT INTO signup_contact_verifications(user_id,method,contact) VALUES ($1,'email','second@example.test')",[second]);
    await db.query(submit,[second]);
    const third='00000000-0000-0000-0000-000000000004';
    await db.query('INSERT INTO auth.users VALUES ($1)',[third]);
    await db.query("INSERT INTO users(id,email,admission_photo_url) VALUES ($1,'third@example.test','https://example.test/early.jpg')",[third]);
    await db.exec(await readFile(new URL('../supabase/migrations/20261215020000_allow_admissions_before_profile_submission.sql',import.meta.url),'utf8'));
    await assert.rejects(db.query(admit,[third]),/Verification needed/);
    await db.query("INSERT INTO signup_contact_verifications(user_id,method,contact) VALUES ($1,'email','third@example.test')",[third]);
    await db.query("UPDATE users SET admission_photo_reason='Please replace' WHERE id=$1",[third]);
    await assert.rejects(db.query(admit,[third]),/Add a profile photo/);
    await db.query("UPDATE users SET admission_photo_reason=NULL WHERE id=$1",[third]);
    await db.query(admit,[third]);
    assert.deepEqual((await db.query('SELECT role,avatar_url FROM users WHERE id=$1',[third])).rows[0],
      {role:'MEMBER',avatar_url:'https://example.test/early.jpg'});
    await db.query(admit,[second]);
    assert.deepEqual((await db.query('SELECT role,avatar_url FROM users WHERE id=$1',[second])).rows[0],
      {role:'MEMBER',avatar_url:'https://example.test/photo.jpg'});
  } finally { await db.close(); }
});
