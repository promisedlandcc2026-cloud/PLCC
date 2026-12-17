/**
 * Prayer reminders (Dec 2026): member choices, admin schedule, alert text, Ka Link push topics.
 * Run: npm run test:prayer-reminders
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanPrefs, cleanScheduleItem, cleanTime, reminderMessage } from '../api/_utils/prayerReminders.ts';
import { cleanTopics } from '../api/_utils/pushAlerts.ts';

describe('member reminder choices', () => {
  it('keeps known gatherings with 5, 10 or 15 minutes, one each', () => {
    assert.deepEqual(
      cleanPrefs([
        { key: 'morning-glory', minutes: 10 },
        { key: 'morning-glory', minutes: 5 },
        { key: 'lunch-hour', minutes: 7 },
        { key: 'not-a-gathering', minutes: 10 },
        { key: 'midnight-watch', minutes: '15' },
      ]),
      [
        { key: 'morning-glory', minutes: 5 },
        { key: 'midnight-watch', minutes: 15 },
      ]
    );
    assert.deepEqual(cleanPrefs('nope'), []);
  });
});

describe('admin prayer times', () => {
  it('accepts 24-hour times only', () => {
    assert.equal(cleanTime('5:30'), '05:30');
    assert.equal(cleanTime('23:59'), '23:59');
    assert.equal(cleanTime('24:00'), null);
    assert.equal(cleanTime('7pm'), null);
  });
  it('needs at least one valid day', () => {
    assert.deepEqual(cleanScheduleItem({ key: 'lunch-hour', time: '13:00', weekdays: [5, 1, 1, 9], active: true }), {
      key: 'lunch-hour',
      name: '',
      weekdays: [1, 5],
      time: '13:00',
      active: true,
    });
    assert.equal(cleanScheduleItem({ key: 'lunch-hour', time: '13:00', weekdays: [], active: true }), null);
    assert.equal(cleanScheduleItem({ key: 'other', time: '13:00', weekdays: [1] }), null);
  });
});

describe('alert text', () => {
  it('says how many minutes are left and opens Ka Link', () => {
    const msg = reminderMessage(
      { gathering_key: 'morning-glory', name: 'Morning Glory', starts_at: '2026-12-18T02:00:00Z' },
      new Date('2026-12-18T01:50:00Z')
    );
    assert.equal(msg.title, 'Morning Glory starts in 10 minutes');
    assert.equal(msg.url, '/community/chat');
    assert.match(String(msg.tag), /^gathering-morning-glory-/);
  });
});

describe('Ka Link phone topics', () => {
  it('keeps chat and prayer reminders without adding church alerts', () => {
    assert.deepEqual(cleanTopics(['chat']), ['chat']);
    assert.deepEqual(cleanTopics(['gathering', 'chat']), ['chat', 'gathering']);
  });
  it('Tribes phones are unchanged', () => {
    assert.deepEqual(cleanTopics(['prayer']), ['church', 'prayer']);
  });
});

describe('wiring', () => {
  it('runs every 5 minutes from the cron and sends once per start', () => {
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
    assert.ok(vercel.crons.some((c: any) => c.path === '/api/warm?task=prayer-reminders' && c.schedule === '*/5 * * * *'));
    const sql = readFileSync('supabase/prayer_reminders.sql', 'utf8');
    assert.match(sql, /on conflict do nothing/);
    assert.match(sql, /Africa\/Kampala/);
  });
});
