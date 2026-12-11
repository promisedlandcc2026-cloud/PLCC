import React, { useEffect, useRef, useState } from 'react';
import { Bell, Building2, Church, Megaphone, Pin, PinOff, Send, ShieldCheck, Trash2, Users } from 'lucide-react';
import { fmtDay, fmtTime, type DepartmentDetail } from '../../lib/departments';
import { Notice } from './Activities';
import { EmptyState, NoteCard, SectionHeading, StatTile, TabLayout, useDeptNav } from './TabKit';
import { AnnouncementButtonPicker, AnnouncementLinkButton, LinkifiedText, NO_BUTTON, buttonFields, type ButtonChoice } from '../../components/common/AnnouncementLinks';

/** Department announcements (Phase 2, Nov 25 2026). Everyone in the department is notified. */
type Audience = 'department' | 'leaders' | 'public' | 'all_departments' | 'all_leaders';
const LEADER_ROLES = ['HEAD', 'ASSISTANT_HEAD', 'SECRETARY', 'TREASURER'];
const AUDIENCE_TAG: Record<Audience, { text: string; cls: string }> = {
  department: { text: 'Department team', cls: 'text-gray-500' },
  leaders: { text: 'Leaders only', cls: 'text-[#8a5a12]' },
  public: { text: 'Whole church · Canaan and Tribes', cls: 'text-emerald-700' },
  all_departments: { text: 'Every department', cls: 'text-gray-500' },
  all_leaders: { text: 'Leaders of every department', cls: 'text-[#8a5a12]' },
};

/** "Who gets to see this?" — three clear choices with how many people each reaches. */
function WhoSees({ value, onChange, deptName, memberCount, leaderCount, mayPublish, mayAllDepts, mayPostHere = true, color }: {
  value: Audience; onChange: (a: Audience) => void; deptName: string; memberCount: number; leaderCount: number | null; mayPublish: boolean; mayAllDepts: boolean;
  /** Can post in this department (leadership outside it may only send to every department). */
  mayPostHere?: boolean; color: string;
}) {
  const options: { key: Audience; icon: React.ReactNode; title: string; text: string; disabled?: boolean }[] = [
    { key: 'department', icon: <Users size={18} />, title: `Everyone in ${deptName}`, text: `${memberCount} ${memberCount === 1 ? 'person' : 'people'} · rings their bell in Canaan`, disabled: !mayPostHere },
    { key: 'leaders', icon: <ShieldCheck size={18} />, title: 'Leaders only', text: `Head, Assistant Head, Secretary and Treasurer${leaderCount != null ? ` · ${leaderCount} ${leaderCount === 1 ? 'person' : 'people'}` : ''}`, disabled: !mayPostHere },
    {
      key: 'public', icon: <Church size={18} />, title: 'The whole church',
      text: mayPublish ? 'Shows on Canaan and Tribes Announcements for every member' : 'Only the department Head can post to the whole church',
      disabled: !mayPublish || !mayPostHere,
    },
    ...(mayAllDepts
      ? [
          { key: 'all_departments' as Audience, icon: <Building2 size={18} />, title: 'Every department', text: 'Posts in every department’s Announcements and rings every member’s bell' },
          { key: 'all_leaders' as Audience, icon: <ShieldCheck size={18} />, title: 'Leaders of every department', text: 'Heads, Assistant Heads, Secretaries and Treasurers of all departments' },
        ]
      : []),
  ];
  return (
    <fieldset className="mt-3">
      <legend className="mb-1.5 text-sm font-bold text-gray-600">Who gets to see this?</legend>
      <div className={`grid gap-2 ${options.length > 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-3'}`} role="radiogroup">
        {options.map((o) => {
          const on = value === o.key;
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={o.disabled}
              onClick={() => onChange(o.key)}
              className={`flex min-h-[64px] items-start gap-2.5 rounded-2xl border-2 p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${on ? 'bg-white shadow-sm' : 'border-gray-100 bg-gray-50/60'}`}
              style={on ? { borderColor: color } : undefined}
            >
              <span className="mt-0.5 shrink-0" style={{ color: on ? color : '#9ca3af' }}>{o.icon}</span>
              <span className="min-w-0">
                <span className="block text-sm font-black text-[#0d1a14]">{o.title}</span>
                <span className="block text-xs text-gray-500">{o.text}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function Announcements({ data, onSave }: { data: DepartmentDetail; onSave: (b: Record<string, unknown>, done?: string) => Promise<void> }) {
  const { can, me, department: d } = data;
  const list = [...(data.announcements || [])].sort((a, b) => Number(b.pinned) - Number(a.pinned) || +new Date(b.createdAt) - +new Date(a.createdAt));
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const [audience, setAudience] = useState<Audience>(data.can['communication.post'] ? 'department' : 'all_departments');
  const [button, setButton] = useState<ButtonChoice>(NO_BUTTON);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const mayModerate = can['members.manage'] || me.isOversight || me.isStructureAdmin;
  const mayPublish = data.myRole === 'HEAD' || me.isFullRights === true;

  // Dec 4: "Announce it" tapped on an activity fills in this form, ready to post.
  const nav = useDeptNav();
  const titleRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (nav?.intent?.kind !== 'announce') return;
    const a = (data.activities || []).find((x) => x.id === (nav.intent as { activityId: string }).activityId);
    nav.clearIntent();
    if (!a) return;
    setTitle(a.title.slice(0, 120));
    setBody(
      [
        `${fmtDay(a.startsAt)} · ${fmtTime(a.startsAt)}${a.endsAt ? `–${fmtTime(a.endsAt)}` : ''} (Uganda time)`,
        a.location ? `Where: ${a.location}` : '',
        a.description || '',
      ].filter(Boolean).join('\n').slice(0, 2000)
    );
    window.setTimeout(() => titleRef.current?.focus(), 50);
  }, [nav, data.activities]);

  if (!data.phase2Ready) return <Notice text="Announcements need a one-time setup. Ask your developer to run plcc_departments_phase2.sql in Supabase." />;

  const run = async (key: string, payload: Record<string, unknown>, done: string) => {
    setBusy(key);
    setErr('');
    try { await onSave(payload, done); return true; } catch (e) { setErr((e as Error).message); return false; } finally { setBusy(''); }
  };

  const latest = list.length ? [...list].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0] : null;

  return (
    <TabLayout
      color={d.color}
      icon={<Megaphone size={22} />}
      title="Announcements"
      subtitle={<>Messages for everyone in {d.name}. Each one rings their bell in Canaan.</>}
      stats={
        <>
          <StatTile label="Announcements" value={list.length} />
          <StatTile label="Pinned" value={list.filter((a) => a.pinned).length} color={d.color} />
          <StatTile label="Latest" value={latest ? new Date(latest.createdAt).toLocaleDateString('en-GB', { timeZone: 'Africa/Kampala', day: 'numeric', month: 'short' }) : '—'} hint={latest?.createdByName} />
          <StatTile label="Last 30 days" value={list.filter((a) => Date.now() - +new Date(a.createdAt) < 30 * 864e5).length} />
        </>
      }
      aside={
        <>
          <NoteCard icon={<Bell size={14} />}>Choose <b>who gets to see</b> each announcement: everyone in {d.name}, just its leaders, or the whole church. Their bell rings in Canaan. Pin the important ones so they stay at the top.</NoteCard>
          {mayModerate ? <NoteCard icon={<Pin size={14} />}>Leaders can pin, unpin or delete any announcement here.</NoteCard> : null}
        </>
      }
    >
      {(can['communication.post'] || data.canPostAllDepartments) && d.isActive ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const selectedAudience: Audience = audience === 'public' && !mayPublish ? 'department' : audience;
            if (button.kind === 'rsvp' && !button.rsvpEventId) { setErr('Choose the event for the RSVP button, or pick No button.'); return; }
            if (button.kind === 'link' && !button.linkUrl.trim()) { setErr('Paste the link for the button, or pick No button.'); return; }
            const everyDept = selectedAudience === 'all_departments' || selectedAudience === 'all_leaders';
            if (everyDept && !window.confirm(selectedAudience === 'all_leaders' ? 'Post this to the leaders of every department?' : 'Post this to every department? Every member’s bell will ring.')) return;
            if (await run('post', { action: 'announcement_post', title, body, pinned, audience: selectedAudience, ...buttonFields(button) }, everyDept ? 'Posted to every department' : 'Posted')) {
              setTitle('');
              setBody('');
              setPinned(false);
              setAudience(can['communication.post'] ? 'department' : 'all_departments');
              setButton(NO_BUTTON);
            }
          }}
          className="rounded-3xl border border-gray-100 bg-white p-4 shadow-[0_1px_2px_rgba(13,26,20,0.04)]"
        >
          <p className="mb-2 text-xs font-black uppercase tracking-wider text-gray-400">New announcement</p>
          <input ref={titleRef} required minLength={2} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full min-h-[48px] rounded-xl border border-gray-200 px-3 text-base font-bold" />
          <textarea maxLength={2000} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your message" className="mt-2 w-full rounded-xl border border-gray-200 p-3 text-base" />
          <WhoSees
            value={audience}
            onChange={setAudience}
            deptName={d.name}
            memberCount={data.memberCount}
            leaderCount={data.members ? data.members.filter((m) => LEADER_ROLES.includes(m.deptRole)).length : null}
            mayPublish={mayPublish}
            mayAllDepts={Boolean(data.canPostAllDepartments)}
            mayPostHere={Boolean(can['communication.post'])}
            color={d.color}
          />
          <AnnouncementButtonPicker value={button} onChange={setButton} rsvpEvents={data.rsvpEvents} />
          <div className="mt-2 flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm font-bold text-gray-600 min-h-[40px]">
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-5 w-5 rounded" /> Pin to top
            </label>
            <button type="submit" disabled={busy === 'post'} className="min-h-[44px] px-5 rounded-xl text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50" style={{ background: d.color }}>
              <Send size={15} aria-hidden /> {busy === 'post' ? 'Posting…' : audience === 'public' ? 'Post to the church' : audience === 'leaders' ? 'Post to leaders' : audience === 'all_departments' ? 'Post to every department' : audience === 'all_leaders' ? 'Post to all leaders' : 'Post'}
            </button>
          </div>
        </form>
      ) : null}

      {err ? <p className="mt-3 text-sm text-red-600">{err}</p> : null}

      {list.length ? (
        <section className="mt-6">
        <SectionHeading title="Posted" count={list.length} />
        <ul className="mt-3 space-y-3">
          {list.map((a) => {
            const mine = a.createdBy === data.me_id;
            return (
              <li key={a.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${a.pinned ? 'border-[#b8862f]/40' : 'border-gray-100'}`}>
                <div className="flex items-start gap-3">
                  <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center" style={{ background: `${d.color}14`, color: d.color }}>{a.pinned ? <Pin size={18} aria-hidden /> : <Megaphone size={18} aria-hidden />}</span>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-[#0d1a14]">{a.title}</p>
                    {(() => {
                      const tag = AUDIENCE_TAG[a.audience || (a.isPublic ? 'public' : 'department')];
                      return <p className={`text-xs font-semibold ${tag.cls}`}>Seen by: {tag.text}</p>;
                    })()}
                    <p className="text-xs text-gray-400">{a.createdByName} · {new Date(a.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Kampala', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{a.pinned ? ' · Pinned' : ''}</p>
                    {a.body ? <p className="mt-2 text-sm text-gray-700 whitespace-pre-line"><LinkifiedText text={a.body} /></p> : null}
                    <AnnouncementLinkButton url={a.linkUrl} label={a.linkLabel} color={d.color} />
                  </div>
                  {mayModerate || (mine && can['communication.post']) ? (
                    <div className="flex gap-1 shrink-0">
                      <button type="button" disabled={!!busy} onClick={() => void run(a.id, { action: 'announcement_pin', announcementId: a.id }, a.pinned ? 'Unpinned' : 'Pinned')} className="h-10 w-10 rounded-xl bg-gray-50 text-gray-500 flex items-center justify-center" aria-label={a.pinned ? 'Unpin' : 'Pin'}>
                        {a.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                      </button>
                      <button type="button" disabled={!!busy} onClick={() => { if (window.confirm('Delete this announcement?')) void run(a.id, { action: 'announcement_delete', announcementId: a.id }, 'Deleted'); }} className="h-10 w-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center" aria-label="Delete">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        </section>
      ) : (
        <div className="mt-6">
          <EmptyState
            color={d.color}
            icon={<Megaphone size={28} />}
            title="No announcements yet"
            text={can['communication.post'] ? 'Post the first one above.' : 'Messages from your leaders will show here.'}
          />
        </div>
      )}
    </TabLayout>
  );
}
