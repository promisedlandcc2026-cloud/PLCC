/**
 * Ministry Discovery page (Dec 12 2026): what a registered member sees when they open a department
 * they have not joined — an invitation into the ministry rather than its internal workspace.
 * Every word comes from the department (its Discovery settings and its own records); sections
 * with nothing published are left out. The join button follows the real request status.
 */
import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Baby,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Globe,
  HandHeart,
  Heart,
  Lightbulb,
  Loader2,
  MapPin,
  Megaphone,
  Mic,
  Music,
  Quote,
  Shield,
  Sparkles,
  Star,
  Sun,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { DEPT_ROLE_LABELS, fmtDay, fmtTime, type DepartmentDetail, type DeptRole } from '../../../lib/departments';
import { BANNER_INFO, bannerImage, embedSrc, type WorkspaceTheme } from '../../../lib/workspace';
import { SECTION_DEFAULT_TITLES, departmentImageUrl, sectionHasContent, type DiscoveryConfig, type DiscoverySection } from '../../../lib/discovery';
import { DeptIcon } from '../DeptIcon';
import { useTrimmedAvatar } from '../../../lib/useTrimmedAvatar';

export const BENEFIT_ICONS: Record<string, LucideIcon> = {
  Heart, Sparkles, Users, HandHeart, BookOpen, Flame, Star, Sun, Shield, Crown, Music, Megaphone, Target, Lightbulb, Globe, Baby, Mic, Camera,
};

const GREEN = '#0f3d2c';
const GOLD = '#d9a93c';
const POSITION = { top: 'center 20%', center: 'center 50%', bottom: 'center 85%' } as const;

export type JoinState = 'join' | 'pending' | 'member' | 'closed';

export function joinStateOf(data: DepartmentDetail): JoinState {
  if (data.amIMember) return 'member';
  if (!data.department.isActive) return 'closed';
  if (data.joins?.requested) return 'pending';
  return 'join';
}

type Props = {
  data: DepartmentDetail;
  config: DiscoveryConfig;
  onBack?: () => void;
  /** Send the join request (the existing department join workflow). */
  onJoin: () => Promise<void>;
  /** For members previewing: open the internal workspace. */
  onOpenWorkspace: () => void;
  /** Editor preview: buttons do nothing. */
  preview?: boolean;
  /** Top-right actions in the hero (switcher, customize). */
  actions?: React.ReactNode;
};

export default function DiscoveryPage({ data, config, onBack, onJoin, onOpenWorkspace, preview, actions }: Props) {
  const d = data.department;
  const leaders = data.discovery?.leaders || data.leadership.map((l) => ({ userId: l.userId, name: l.name, deptRole: l.deptRole, title: l.title, avatarUrl: null }));
  const activities = (data.publishedActivities || []).filter((a) => +new Date(a.endsAt || a.startsAt) >= Date.now()).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  const live = { mission: d.mission, responsibilities: d.responsibilities.length, leaders: leaders.length, activities: activities.length };
  const sections = config.sections.filter((s) => !s.hidden && sectionHasContent(s, live));
  const hasLeaders = sections.some((s) => s.type === 'leaders');
  const anchor = (t: string) => `discover-${t}`;
  const scrollTo = (t: string) => document.getElementById(anchor(t))?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="pb-24">
      <Hero
        data={data}
        config={config}
        onBack={onBack}
        actions={actions}
        join={<JoinButton data={data} onJoin={onJoin} onOpenWorkspace={onOpenWorkspace} preview={preview} size="lg" />}
        onLeaders={config.hero.showLeadersButton && hasLeaders ? () => scrollTo('leaders') : undefined}
      />
      <div className="mx-auto max-w-6xl space-y-14 px-4 pt-12 sm:space-y-16 sm:px-6 sm:pt-14">
        {sections.map((s) => (
          <section key={s.id} id={anchor(s.type)} className="scroll-mt-24" aria-labelledby={`${anchor(s.type)}-h`}>
            {s.type === 'join' ? (
              <JoinBand data={data} s={s} join={<JoinButton data={data} onJoin={onJoin} onOpenWorkspace={onOpenWorkspace} preview={preview} size="lg" />} />
            ) : (
              <>
                <SectionHead id={`${anchor(s.type)}-h`} s={s} />
                {s.type === 'purpose' ? <Purpose s={s} /> : null}
                {s.type === 'gallery' ? <Gallery s={s} name={d.name} /> : null}
                {s.type === 'focus' ? <Focus data={data} s={s} /> : null}
                {s.type === 'leaders' ? <Leaders leaders={leaders} /> : null}
                {s.type === 'activities' ? <Activities items={activities.slice(0, 6)} /> : null}
                {s.type === 'testimonies' ? <Testimonies s={s} /> : null}
                {s.type === 'expect' ? <Expect s={s} /> : null}
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ hero */

function Hero({ data, config, onBack, actions, join, onLeaders }: { data: DepartmentDetail; config: DiscoveryConfig; onBack?: () => void; actions?: React.ReactNode; join: React.ReactNode; onLeaders?: () => void }) {
  const d = data.department;
  const h = config.hero;
  const img = bannerImage({ banner: h.banner } as WorkspaceTheme);
  const [ok, setOk] = useState(true);
  const gold = h.banner.kind === 'preset' && h.banner.preset === 'gold';
  const solid = h.banner.kind === 'preset' && !BANNER_INFO[h.banner.preset]?.image;
  return (
    <header className="relative z-20 text-white" style={{ background: gold ? 'linear-gradient(135deg,#6e5219,#b8862f)' : `linear-gradient(135deg, ${d.color}, #0b2219)` }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {img && ok && !solid ? <img src={img} alt="" onError={() => setOk(false)} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: POSITION[h.bannerPosition] }} /> : null}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(7,22,15,0.9) 0%, rgba(7,22,15,0.7) 42%, rgba(7,22,15,0.2) 78%, rgba(7,22,15,0.05) 100%)' }} />
        <div className="absolute inset-x-0 bottom-0 h-28" style={{ background: 'linear-gradient(0deg, rgba(7,22,15,0.55), transparent)' }} />
      </div>
      <div className="relative mx-auto flex min-h-[440px] max-w-6xl flex-col px-4 pb-10 pt-5 sm:min-h-[500px] sm:px-6 sm:pb-14">
        <div className="flex items-center justify-between gap-3">
          {onBack ? (
            <button type="button" onClick={onBack} className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap text-sm font-bold text-white/85 hover:text-white">
              <ArrowLeft size={16} aria-hidden /> <span className="hidden sm:inline">All departments</span><span className="sm:hidden">Departments</span>
            </button>
          ) : <span />}
          {actions}
        </div>
        <div className="mt-auto max-w-2xl pt-10">
          <div className="flex items-center gap-3">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ecc970] to-[#b8862f] text-[#3b2a0a] shadow-lg">
              <DeptIcon name={d.icon} size={30} />
            </span>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.22em] text-[#f1d98a]">{d.name}</p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold text-white/85"><Users size={15} aria-hidden /> {data.memberCount} {data.memberCount === 1 ? 'person serves' : 'people serve'} here</p>
            </div>
          </div>
          <h1 className="mt-5 text-[34px] font-semibold leading-[1.08] sm:text-[54px]" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>
            {h.headline || d.name}
          </h1>
          {(h.welcome || d.mission) ? <p className="mt-4 max-w-xl text-base leading-relaxed text-white/90 sm:text-lg">{h.welcome || d.mission}</p> : null}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {join}
            {onLeaders ? (
              <button type="button" onClick={onLeaders} className="inline-flex min-h-[52px] items-center gap-2.5 rounded-2xl border border-white/45 bg-black/20 px-6 text-base font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/15">
                <Users size={18} aria-hidden /> Meet our leaders
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

export function JoinButton({ data, onJoin, onOpenWorkspace, preview, size = 'md' }: { data: DepartmentDetail; onJoin: () => Promise<void>; onOpenWorkspace: () => void; preview?: boolean; size?: 'md' | 'lg' }) {
  const state = joinStateOf(data);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const base = `inline-flex items-center justify-center gap-2.5 rounded-2xl font-bold tracking-[0.01em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f1d98a] disabled:cursor-default ${size === 'lg' ? 'min-h-[52px] px-6 text-base' : 'min-h-[46px] px-5 text-sm'}`;
  // Solid gold, one crisp edge and a soft lift — reads cleanly on the photo and on green.
  const goldBtn = `${base} border border-[#c9972f] bg-[#e7b94b] text-[#241a05] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_16px_-8px_rgba(0,0,0,0.55)] hover:bg-[#efc562] active:bg-[#dcae3f]`;
  if (state === 'member') {
    return <button type="button" disabled={preview} onClick={onOpenWorkspace} className={goldBtn}>Open department workspace <ArrowRight size={18} aria-hidden /></button>;
  }
  if (state === 'pending') {
    return <span className={`${base} border border-white/50 bg-white/95 text-[#3b2a0a]`} role="status"><Clock size={18} aria-hidden /> Request pending</span>;
  }
  if (state === 'closed') {
    return <span className={`${base} border border-white/40 bg-white/80 text-gray-600`}>Not taking new members</span>;
  }
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={busy || preview}
        onClick={async () => {
          setBusy(true);
          setErr('');
          try { await onJoin(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
        }}
        className={goldBtn}
      >
        {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Heart size={18} aria-hidden />} Request to join ministry
      </button>
      {err ? <span role="alert" className="mt-2 rounded-lg bg-white px-2 py-1 text-sm font-semibold text-red-700">{err}</span> : null}
    </span>
  );
}

/* --------------------------------------------------------------- sections */

function SectionHead({ id, s }: { id: string; s: DiscoverySection }) {
  return (
    <div className="mb-6 max-w-2xl">
      <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em]" style={{ color: '#a77b22' }}><span className="h-px w-8 bg-current" aria-hidden /> {SECTION_DEFAULT_TITLES[s.type]}</p>
      <h2 id={id} className="mt-2 text-[28px] font-semibold leading-tight text-[#0d1a14] sm:text-[34px]" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>{s.title || SECTION_DEFAULT_TITLES[s.type]}</h2>
      {s.intro ? <p className="mt-2 text-base text-[#4a564f]">{s.intro}</p> : null}
    </div>
  );
}

const card = 'rounded-[22px] border border-[#ece6d6] bg-white shadow-[0_2px_12px_-6px_rgba(60,45,20,0.18)]';

function Purpose({ s }: { s: DiscoverySection }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {(s.benefits || []).map((b, i) => {
        const Icon = BENEFIT_ICONS[b.icon] || Sparkles;
        return (
          <div key={i} className={`${card} relative overflow-hidden p-6`}>
            <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(110% 80% at 100% 100%, rgba(248,226,178,0.45), transparent 55%)' }} />
            <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: `linear-gradient(150deg, #2a6b49, ${GREEN})` }}><Icon size={22} aria-hidden /></span>
            <h3 className="relative mt-4 text-lg font-black text-[#0d1a14]">{b.title}</h3>
            {b.text ? <p className="relative mt-1.5 text-[15px] leading-relaxed text-[#4a564f]">{b.text}</p> : null}
          </div>
        );
      })}
    </div>
  );
}

function Gallery({ s, name }: { s: DiscoverySection; name: string }) {
  const photos = s.photos || [];
  const videos = (s.videos || []).map((v) => embedSrc(v)).filter(Boolean) as { src: string }[];
  return (
    <div className="space-y-4">
      {photos.length ? (
        <div className="grid auto-rows-[160px] grid-cols-2 gap-3 sm:auto-rows-[200px] md:grid-cols-4">
          {photos.map((p, i) => {
            const url = departmentImageUrl(p.path);
            const big = i === 0 && photos.length > 2;
            return (
              <figure key={p.path} className={`group relative overflow-hidden rounded-[20px] bg-[#e9e3d3] ${big ? 'col-span-2 row-span-2' : ''}`}>
                {url ? <img src={url} alt={p.caption || `${name} ministry photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : null}
                {p.caption ? <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2.5 pt-8 text-sm font-semibold text-white">{p.caption}</figcaption> : null}
              </figure>
            );
          })}
        </div>
      ) : null}
      {videos.length ? (
        <div className={`grid gap-4 ${videos.length > 1 ? 'md:grid-cols-2' : ''}`}>
          {videos.map((v, i) => (
            <div key={i} className="overflow-hidden rounded-[20px] bg-black shadow-lg">
              <iframe src={v.src} title={`${name} video ${i + 1}`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" allow="encrypted-media; picture-in-picture; fullscreen" className="block aspect-video w-full border-0" />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Focus({ data, s }: { data: DepartmentDetail; s: DiscoverySection }) {
  const d = data.department;
  const objectives = s.objectives || [];
  return (
    <div className={`grid gap-5 ${d.mission && (d.responsibilities.length || objectives.length) ? 'lg:grid-cols-[1.1fr_1fr]' : ''}`}>
      {d.mission ? (
        <div className="relative overflow-hidden rounded-[22px] p-7 text-white sm:p-8" style={{ background: `linear-gradient(150deg, #1d5a3c, ${GREEN})` }}>
          <Target size={26} className="text-[#f1d98a]" aria-hidden />
          <p className="mt-4 text-xs font-black uppercase tracking-[0.2em] text-[#f1d98a]">Our mission</p>
          <p className="mt-2 text-xl leading-relaxed sm:text-[22px]" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>{d.mission}</p>
          {d.coreValues.length ? (
            <div className="mt-6 flex flex-wrap gap-2">
              {d.coreValues.map((v, i) => <span key={i} className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-sm font-bold">{v}</span>)}
            </div>
          ) : null}
        </div>
      ) : null}
      {d.responsibilities.length || objectives.length ? (
      <div className={`${card} p-6 sm:p-7 ${d.mission ? '' : 'lg:col-span-2'}`}>
        {d.responsibilities.length ? (
          <>
            <h3 className="text-lg font-black text-[#0d1a14]">What we do</h3>
            <ol className="mt-4 space-y-3">
              {d.responsibilities.map((r, i) => (
                <li key={i} className="flex gap-3 text-[15px] text-[#34413a]">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black text-white" style={{ background: GREEN }}>{i + 1}</span>
                  <span className="pt-1">{r}</span>
                </li>
              ))}
            </ol>
          </>
        ) : null}
        {objectives.length ? (
          <>
            <h3 className={`text-lg font-black text-[#0d1a14] ${d.responsibilities.length ? 'mt-6 border-t border-[#f0eadc] pt-5' : ''}`}>Our objectives</h3>
            <ul className="mt-3 space-y-2.5">
              {objectives.map((o, i) => <li key={i} className="flex gap-3 text-[15px] text-[#34413a]"><CheckCircle2 size={20} className="mt-0.5 shrink-0" style={{ color: GOLD }} aria-hidden /> {o}</li>)}
            </ul>
          </>
        ) : null}
      </div>
      ) : null}
    </div>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('') || '?';
}

function Leaders({ leaders }: { leaders: NonNullable<DepartmentDetail['discovery']>['leaders'] }) {
  return (
    <div className="flex flex-wrap justify-center gap-4">
      {leaders.map((l) => (
        <div key={l.userId} className={`${card} flex w-full flex-col items-center p-6 text-center sm:w-[calc(50%-0.5rem)] lg:w-[calc(25%-0.75rem)]`}>
          {/* Gold ring, then the photo filling the circle (faces sit in the upper part of most photos). */}
          <span className="block h-[104px] w-[104px] shrink-0 rounded-full bg-[#f1e3bd] p-1">
            {l.avatarUrl ? (
              <LeaderPhoto url={l.avatarUrl} />
            ) : (
              <span className="flex h-full w-full items-center justify-center rounded-full text-2xl font-black text-white" style={{ background: `linear-gradient(150deg, #2a6b49, ${GREEN})` }}>{initials(l.name)}</span>
            )}
          </span>
          <p className="mt-4 text-lg font-black text-[#0d1a14]">{l.name}</p>
          <p className="mt-1 rounded-full bg-[#fdf3d9] px-3 py-0.5 text-xs font-black uppercase tracking-wider text-[#7a5c1e]">{DEPT_ROLE_LABELS[l.deptRole as DeptRole] || l.deptRole}</p>
          {l.title ? <p className="mt-2 text-sm text-[#5a655e]">{l.title}</p> : null}
        </div>
      ))}
    </div>
  );
}

/** A leader's photo, with any white border baked into the picture trimmed so the face is centred. */
function LeaderPhoto({ url }: { url: string }) {
  const src = useTrimmedAvatar(url);
  const trimmed = Boolean(src && src.startsWith('data:'));
  return (
    <span className="block h-full w-full overflow-hidden rounded-full bg-[#efe9db]">
      {src ? <img src={src} alt="" loading="lazy" className={`h-full w-full object-cover ${trimmed ? '' : 'scale-[1.08]'}`} style={{ objectPosition: trimmed ? '50% 50%' : '50% 28%' }} /> : null}
    </span>
  );
}

function Activities({ items }: { items: DepartmentDetail['publishedActivities'] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {items.map((a) => {
        const day = fmtDay(a.startsAt).split(' ');
        return (
          <div key={a.id} className={`${card} flex gap-4 p-5`}>
            <span className="flex h-[68px] w-[64px] shrink-0 flex-col items-center justify-center rounded-2xl text-white" style={{ background: `linear-gradient(150deg, #2a6b49, ${GREEN})` }}>
              <span className="text-[11px] font-bold uppercase text-[#f1d98a]">{day[2] || ''}</span>
              <span className="text-2xl font-black leading-none">{day[1] || ''}</span>
            </span>
            <div className="min-w-0">
              <p className="text-lg font-black text-[#0d1a14]">{a.title}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#5a655e]">
                <span className="inline-flex items-center gap-1"><Clock size={14} aria-hidden /> {day[0]} · {fmtTime(a.startsAt)} EAT</span>
                {a.location ? <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden /> {a.location}</span> : null}
              </p>
              {a.description ? <p className="mt-2 line-clamp-2 text-sm text-[#4a564f]">{a.description}</p> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Testimonies({ s }: { s: DiscoverySection }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {(s.testimonies || []).map((t, i) => (
        <figure key={i} className={`${card} flex flex-col p-6`}>
          <Quote size={28} style={{ color: GOLD }} aria-hidden />
          <blockquote className="mt-3 flex-1 text-[16px] leading-relaxed text-[#34413a]" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>{t.text}</blockquote>
          <figcaption className="mt-5 border-t border-[#f0eadc] pt-4">
            <p className="font-black text-[#0d1a14]">{t.name}</p>
            {t.role ? <p className="text-sm text-[#5a655e]">{t.role}</p> : null}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

function Expect({ s }: { s: DiscoverySection }) {
  const reqs = s.requirements || [];
  return (
    <div className={`${card} grid gap-6 p-6 sm:p-8 ${reqs.length && s.commitment ? 'lg:grid-cols-[1.3fr_1fr]' : ''}`}>
      {reqs.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          {reqs.map((r, i) => (
            <li key={i} className="flex gap-3 rounded-2xl bg-[#faf7ef] p-3.5 text-[15px] text-[#34413a]">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white" style={{ background: GREEN }}><Check size={14} aria-hidden /></span>
              {r}
            </li>
          ))}
        </ul>
      ) : null}
      {s.commitment ? (
        <div className="rounded-2xl border border-[#efdcab] bg-[#fdf6e3] p-5">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#a77b22]">Our commitment</p>
          <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-[#3d3320]">{s.commitment}</p>
        </div>
      ) : null}
    </div>
  );
}

function JoinBand({ data, s, join }: { data: DepartmentDetail; s: DiscoverySection; join: React.ReactNode }) {
  const d = data.department;
  return (
    <div className="relative overflow-hidden rounded-[28px] px-6 py-10 text-center text-white sm:px-12 sm:py-14" style={{ background: `linear-gradient(135deg, #1d5a3c, ${GREEN} 55%, #0a2a1d)` }}>
      <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full" style={{ background: 'radial-gradient(circle, rgba(241,217,138,0.35), transparent 70%)' }} />
      <span aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 h-64 w-64 rounded-full" style={{ background: 'radial-gradient(circle, rgba(241,217,138,0.18), transparent 70%)' }} />
      <div className="relative mx-auto max-w-2xl">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ecc970] to-[#b8862f] text-[#3b2a0a]"><DeptIcon name={d.icon} size={28} /></span>
        <h2 id={`discover-join-h`} className="mt-5 text-[30px] font-semibold leading-tight sm:text-[40px]" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>{s.title || SECTION_DEFAULT_TITLES.join}</h2>
        <p className="mt-3 text-base leading-relaxed text-white/85 sm:text-lg">
          {s.message || `Ready to serve with ${d.name}? Send a request and the department’s leaders will welcome you in.`}
        </p>
        <div className="mt-7 flex justify-center">{join}</div>
        <p className="mt-4 text-sm text-white/65">{data.memberCount} {data.memberCount === 1 ? 'person already serves' : 'people already serve'} in {d.name}.</p>
      </div>
    </div>
  );
}
