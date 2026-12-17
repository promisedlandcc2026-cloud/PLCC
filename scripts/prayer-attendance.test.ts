/**
 * Prayer Attendance report (Dec 2026).
 * Run: npm run test:prayer-attendance
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { busiestSlots, eatDateTime, heatHours, heatLevel, hourLabel, toCsv, trendSeries } from '../lib/prayerAttendanceView.ts';
import { cleanNote, reportDays, REPORT_ROLES } from '../api/_utils/prayerAttendance.ts';

describe('labels (Uganda time)', () => {
  it('shows East Africa Time', () => {
    assert.equal(eatDateTime('2026-12-17T02:02:00Z'), 'Thu 17 Dec, 5:02 AM');
    assert.equal(eatDateTime(null), '');
    assert.equal(hourLabel(0), '12 AM');
    assert.equal(hourLabel(13), '1 PM');
  });
});

describe('busiest times', () => {
  const cells = [
    { dow: 1, hour: 5, avg: 40, sessions: 4 },
    { dow: 1, hour: 13, avg: 12, sessions: 4 },
    { dow: 5, hour: 0, avg: 55, sessions: 1 },
  ];
  it('orders by average people per call', () => {
    assert.deepEqual(busiestSlots(cells, 2).map((c) => c.hour), [0, 5]);
  });
  it('uses only hours that had calls as columns', () => {
    assert.deepEqual(heatHours(cells), [0, 5, 13]);
  });
  it('shades relative to the busiest slot', () => {
    assert.equal(heatLevel(0, 55), 0);
    assert.equal(heatLevel(55, 55), 4);
    assert.equal(heatLevel(12, 55), 1);
  });
});

describe('weekly trend', () => {
  it('fills missing weeks with zero', () => {
    const s = trendSeries([
      { week: '2026-12-07', room: 'Morning Glory', attendees: 120, sessions: 7 },
      { week: '2026-12-14', room: 'Morning Glory', attendees: 150, sessions: 7 },
      { week: '2026-12-14', room: 'Midnight Watch', attendees: 30, sessions: 3 },
    ]);
    assert.deepEqual(s.weeks, ['2026-12-07', '2026-12-14']);
    assert.deepEqual(s.rooms.find((r) => r.room === 'Midnight Watch')?.values, [0, 30]);
  });
});

describe('CSV export', () => {
  it('quotes commas and blocks spreadsheet formulas', () => {
    assert.equal(toCsv(['a', 'b'], [['x, y', '=SUM(1)']]), 'a,b\n"x, y","\'=SUM(1)"');
  });
});

describe('server rules', () => {
  it('only allows 7, 30 or 90 days', () => {
    assert.equal(reportDays('30'), 30);
    assert.equal(reportDays('365'), 7);
    assert.equal(reportDays('abc', 30), 30);
  });
  it('trims notes to 500 characters', () => {
    assert.equal(cleanNote('  called   twice '), 'called twice');
    assert.equal(cleanNote(''), null);
    assert.equal(cleanNote('x'.repeat(600))?.length, 500);
  });
  it('is for leadership only (plus Ka Link Admins by right)', () => {
    assert.deepEqual([...REPORT_ROLES].sort(), ['ADMIN', 'PASTOR', 'SUPER_ADMIN']);
  });
  it('is routed and summarised in SQL, with bots excluded', () => {
    assert.match(readFileSync('api/_utils/core.ts', 'utf8'), /case 'prayer-attendance'/);
    const sql = readFileSync('supabase/prayer_attendance_report.sql', 'utf8');
    assert.match(sql, /p_user is not null or p_identity like 'guest-%'/);
    assert.match(sql, /Africa\/Kampala/);
    assert.match(sql, /grant execute on function public\.prayer_attendance_summary\(timestamptz, timestamptz\) to service_role/);
  });
});
