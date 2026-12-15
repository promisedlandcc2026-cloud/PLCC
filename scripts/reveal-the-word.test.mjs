import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import game from '../lib/revealTheWord.ts';

test('daily puzzles have a valid answer and scrambled tiles', () => {
  for (let offset=0; offset<14; offset++) {
    const day = game.revealDay(new Date(Date.UTC(2026,11,15+offset)));
    const puzzle = game.revealPuzzle(day);
    assert.deepEqual([...puzzle.word].sort(), [...puzzle.letters].sort());
    assert.ok(puzzle.choices.includes(puzzle.word));
    assert.ok(puzzle.verse.includes(puzzle.word));
    assert.ok(game.isRevealAnswer(puzzle.word.toLowerCase(), puzzle.word));
  }
  assert.equal(game.revealDay(new Date('2026-12-15T21:00:00Z')), '2026-12-16');
});

test('game reward is parent-scoped and shared across two parents', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE TABLE public.users(id uuid PRIMARY KEY, role text, name text);
      CREATE TABLE public.members(id uuid PRIMARY KEY);
      CREATE TABLE public.household_members(member_id uuid,status text,relationship_type text);
      CREATE TABLE public.audit_logs(user_id uuid, action text, resource_type text, resource_id text, details text, severity text);
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/awc_bucks_phase_1.sql',import.meta.url),'utf8'));
    await db.exec(`
      CREATE TABLE public.test_parents(parent_id uuid, child_id uuid);
      CREATE FUNCTION public.awc_bucks_is_linked_parent(p_user uuid,p_child uuid) RETURNS boolean
      LANGUAGE sql AS 'SELECT EXISTS (SELECT 1 FROM public.test_parents WHERE parent_id=p_user AND child_id=p_child)';
      CREATE OR REPLACE FUNCTION public.awc_bucks_audit(p_user uuid,p_action text,p_resource_id text,p_details jsonb)
      RETURNS void LANGUAGE sql AS 'SELECT';
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/awc_bucks_reveal_the_word.sql',import.meta.url),'utf8'));
    const child = '00000000-0000-4000-8000-000000000001';
    const parents = ['00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'];
    const unrelated = '00000000-0000-4000-8000-000000000004';
    await db.query('INSERT INTO members VALUES ($1)', [child]);
    for (const actor of [...parents, unrelated]) await db.query("INSERT INTO users(id,role) VALUES ($1,'MEMBER')",[actor]);
    for (const parent of parents) await db.query('INSERT INTO test_parents VALUES ($1,$2)',[parent,child]);

    const claim = 'SELECT public.awc_bucks_claim_reveal_word($1,$2,(now() AT TIME ZONE \'Africa/Kampala\')::date) AS reward';
    await assert.rejects(db.query(claim,[unrelated,child]), /not_authorized/);
    assert.deepEqual((await db.query(claim,[parents[0],child])).rows[0].reward,{ok:true,amount:5,duplicate:false,balance:5});
    assert.deepEqual((await db.query(claim,[parents[1],child])).rows[0].reward,{ok:true,amount:5,duplicate:true,balance:5});
    assert.equal((await db.query('SELECT count(*)::int AS n FROM awc_bucks_ledger')).rows[0].n,1);
    assert.equal((await db.query("SELECT has_function_privilege('authenticated','public.awc_bucks_claim_reveal_word(uuid,uuid,date)','EXECUTE') AS allowed")).rows[0].allowed,false);
  } finally { await db.close(); }
});
