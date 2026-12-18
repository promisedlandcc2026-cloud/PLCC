import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronLeft, Info, Loader2, Monitor, Smartphone } from 'lucide-react';
import { fetchKidsView, ParentDependentError, updateParentDependent, type KidsTheme, type KidsViewData } from '../../lib/parentDependentsClient';
import { BTN, CLAY, FONT, useKidsFont, verseOfTheWeek } from '../../lib/kidsLook';

/* My Theme Studio — opened from Kids View > My Theme. Children pick the world their
   Kids View and My Bible are dressed in. Soft Garden and Adventure are live; the
   other four are shown as "Coming soon" until their full artwork set is ready. */

type WorldId = KidsTheme | 'noahs_ark' | 'royal_kingdom' | 'little_shepherd' | 'star_explorer';

type World = { id: WorldId; name: string; icon: string; desc: string; colors: [string, string, string]; live: boolean };

const WORLDS: World[] = [
  { id: 'soft_garden', name: 'Soft Garden', icon: '🌸', desc: 'Flowers, rainbows and little lambs.', colors: ['#FED0B7', '#A8C18C', '#9161B5'], live: true },
  { id: 'adventure', name: 'Adventure', icon: '⛰️', desc: 'Mountains and brave explorers.', colors: ['#A8D6F1', '#1B5A78', '#FBCA42'], live: true },
  { id: 'noahs_ark', name: 'Noah’s Ark', icon: '🌈', desc: 'Animals and rainbow skies.', colors: ['#A3D7F2', '#3795A4', '#E5AB39'], live: false },
  { id: 'royal_kingdom', name: 'Royal Kingdom', icon: '👑', desc: 'Castles and golden crowns.', colors: ['#D5BEF4', '#7D53AA', '#F3C14B'], live: false },
  { id: 'little_shepherd', name: 'Little Shepherd', icon: '🐑', desc: 'Peaceful fields and friendly sheep.', colors: ['#FEE8BE', '#5D8641', '#BD7F47'], live: false },
  { id: 'star_explorer', name: 'Star Explorer', icon: '⭐', desc: 'Discover the wonders of creation.', colors: ['#CEBFF4', '#3F468C', '#E7A930'], live: false },
];

/* What the live preview looks like for each world that is switched on. */
const PREVIEW: Record<KidsTheme, { bg: string; scene: string; avatar: string; ink: string; muted: string; ring: string; tile: string; verseInk: string }> = {
  soft_garden: {
    bg: 'linear-gradient(180deg,#FBE9F0 0%,#F6EEF3 55%,#E7F1DA 100%)',
    scene: '/kids-view/g-scenery.webp',
    avatar: '/kids-view/g-avatar.webp',
    ink: '#12301E',
    muted: '#3D4A41',
    ring: '#FFFFFF',
    tile: 'rgba(255,255,255,.92)',
    verseInk: '#4A1366',
  },
  adventure: {
    bg: 'linear-gradient(180deg,#1B4E86 0%,#1A5A93 60%,#0F4C7E 100%)',
    scene: '/kids-view/b-scenery.webp',
    avatar: '/kids-view/b-avatar.webp',
    ink: '#FFFFFF',
    muted: 'rgba(255,255,255,.88)',
    ring: '#F2C24B',
    tile: 'rgba(255,255,255,.95)',
    verseInk: '#14284A',
  },
};

const GREEN = '#12502C';
const GREEN_BTN = 'linear-gradient(180deg,#2E7D3C 0%,#1C5E2B 100%)';

function Preview({ theme, name, data, mobile }: { theme: KidsTheme; name: string; data: KidsViewData | null; mobile: boolean }) {
  const p = PREVIEW[theme];
  const verse = useMemo(verseOfTheWeek, []);
  const stats = [
    { icon: '🔥', value: data?.stats.weekStreak ?? 0, label: 'My Streak' },
    { icon: '⭐', value: data?.stats.lifetimePoints ?? 0, label: 'My Points' },
    { icon: '🪙', value: data?.bucks?.balance ?? 0, label: 'PLCC Bucks' },
    { icon: '🏆', value: data?.level.level ?? 1, label: 'My Level' },
  ];
  return (
    <div
      className={`relative overflow-hidden rounded-[26px] mx-auto transition-[max-width] duration-300 ${mobile ? 'max-w-[380px]' : 'max-w-full'}`}
      style={{ background: p.bg, boxShadow: CLAY, border: '3px solid rgba(255,255,255,.95)' }}
      aria-label={`Preview of the ${theme === 'adventure' ? 'Adventure' : 'Soft Garden'} world`}
      role="img"
    >
      <img
        src={p.scene}
        alt=""
        aria-hidden
        className={`absolute top-0 right-0 object-cover ${mobile ? 'w-full h-[150px] opacity-70' : 'w-[62%] h-[78%]'}`}
        style={mobile ? { maskImage: 'linear-gradient(180deg,#000 40%,transparent)', WebkitMaskImage: 'linear-gradient(180deg,#000 40%,transparent)' } : { maskImage: 'linear-gradient(90deg,transparent,#000 30%)', WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 30%)' }}
      />
      <div className="relative p-3 sm:p-4">
        <div className="flex items-center justify-between rounded-full bg-white/90 px-3 py-1.5 shadow-sm">
          <span className="flex items-center gap-2 font-semibold text-[15px]" style={{ color: '#12301E' }}>
            <img src="/images/plcc-mark.png" alt="" className="w-7 h-7 object-contain" />
            My Little World of Faith
          </span>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[15px] font-bold text-amber-900">⭐ {data?.stats.lifetimePoints ?? 0}</span>
        </div>

        <div className={`flex items-center gap-3 sm:gap-4 ${mobile ? 'mt-4' : 'mt-6'}`}>
          <img src={p.avatar} alt="" className={`${mobile ? 'w-20 h-20' : 'w-24 h-24 sm:w-28 sm:h-28'} rounded-full object-cover shrink-0`} style={{ border: `4px solid ${p.ring}`, boxShadow: '0 8px 18px rgba(0,0,0,.18)' }} />
          <div className="min-w-0">
            <p className={`${mobile ? 'text-2xl' : 'text-3xl sm:text-[2.2rem]'} font-bold leading-tight`} style={{ color: p.ink, textShadow: theme === 'adventure' ? '0 2px 6px rgba(0,0,0,.3)' : '0 1px 8px rgba(255,255,255,.8)' }}>
              Hello, {name}!
            </p>
            <p className="text-[15px] sm:text-base font-medium" style={{ color: p.muted }}>
              Learn, grow and shine with Jesus.
            </p>
          </div>
        </div>

        <div className={`mt-4 grid gap-2.5 ${mobile ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.9fr)]'}`}>
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl px-2 py-2.5 text-center" style={{ background: p.tile, boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}>
              <div className="text-2xl leading-none" aria-hidden>
                {s.icon}
              </div>
              <div className="mt-1 text-2xl font-bold" style={{ color: '#12301E' }}>
                {s.value}
              </div>
              <div className="text-[13px] font-medium" style={{ color: '#3D4A41' }}>
                {s.label}
              </div>
            </div>
          ))}
          <div className={`rounded-2xl px-4 py-3 ${mobile ? 'col-span-2' : 'col-span-2 md:col-span-1'}`} style={{ background: p.tile, boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}>
            <p className="text-xs font-bold uppercase tracking-wide" style={{ color: p.verseInk }}>
              Verse of the Week
            </p>
            <p className="mt-1 text-[15px] font-semibold italic leading-snug" style={{ color: p.verseInk }}>
              “{verse.text}”
            </p>
            <p className="mt-1 text-[13px] font-medium" style={{ color: p.verseInk, opacity: 0.8 }}>
              {verse.ref}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function KidsThemeStudioPage() {
  useKidsFont();
  const { childId = '' } = useParams<{ childId: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<KidsViewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<KidsTheme>('soft_garden');
  const [mobile, setMobile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    fetchKidsView(childId)
      .then((d) => {
        if (!live) return;
        setData(d);
        setPicked(d.child.theme || 'soft_garden');
      })
      .catch((err) => live && setError(err instanceof ParentDependentError ? err.message : 'Could not open the Theme Studio.'))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [childId]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  const name = (data?.child.firstName || '').replace(/\([^)]*\)?|\)/g, ' ').trim().split(/\s+/)[0] || 'Friend';
  const current: KidsTheme = data?.child.theme || 'soft_garden';
  const back = `/family/kids/${childId}`;

  const apply = async () => {
    if (saving) return;
    if (picked === current) {
      navigate(back);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await updateParentDependent({ childId, kidsTheme: picked });
      navigate(back);
    } catch (err) {
      setSaveError(err instanceof ParentDependentError ? err.message : 'Could not change the theme. Try again.');
      setSaving(false);
    }
  };

  const choose = (w: World) => {
    if (!w.live) {
      setNotice(`${w.name} is coming soon!`);
      return;
    }
    setPicked(w.id as KidsTheme);
  };

  /* Arrow keys move between the worlds that are switched on, like a normal radio group. */
  const onKey = (e: React.KeyboardEvent) => {
    const live = WORLDS.filter((w) => w.live).map((w) => w.id as KidsTheme);
    const i = live.indexOf(picked);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      setPicked(live[(i + 1) % live.length]);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      setPicked(live[(i - 1 + live.length) % live.length]);
    }
  };

  return (
    <div className="min-h-screen p-2.5 sm:p-5" style={{ background: 'linear-gradient(160deg,#FBEFF3 0%,#F6F0F6 50%,#F1F4EC 100%)', fontFamily: FONT, color: '#12301E' }}>
      <div className="max-w-[1120px] mx-auto space-y-5 sm:space-y-6">
        {/* Top bar */}
        <header className="kids-bible-bar relative flex items-center rounded-full bg-white/90 p-1.5 pr-4 min-h-[56px]" style={{ boxShadow: CLAY }}>
          <Link to={back} className="relative z-10 min-h-[44px] inline-flex items-center gap-1 rounded-full px-3 font-semibold hover:bg-black/5" style={{ color: '#3A1A5A' }}>
            <ChevronLeft size={22} aria-hidden />
            <span className="sr-only sm:not-sr-only">Kids View</span>
          </Link>
          <h1 className="absolute inset-x-0 flex items-center justify-center gap-2 text-xl font-bold tracking-wide pointer-events-none" style={{ color: GREEN }}>
            <img src="/images/plcc-mark.png" alt="" className="w-9 h-9 object-contain" />
            PLCC KIDS
          </h1>
        </header>

        {/* Hero */}
        <section className="relative overflow-hidden rounded-[28px] min-h-[200px] sm:min-h-0 sm:aspect-[1134/208]" style={{ boxShadow: CLAY, border: '3px solid rgba(255,255,255,.95)', background: '#FBE7EF' }}>
          <img src="/theme-studio/hero.webp" alt="Two children painting a rainbow together" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: '75% 50%' }} />
          <span aria-hidden className="absolute inset-0 sm:hidden" style={{ background: 'linear-gradient(90deg, rgba(252,236,242,.95) 0%, rgba(252,236,242,.75) 55%, rgba(252,236,242,0) 85%)' }} />
          <div className="relative h-full flex flex-col justify-center p-5 sm:pl-[6%] max-w-[70%] sm:max-w-[44%]">
            <h2 className="flex items-start gap-2 text-[2rem] sm:text-[2rem] lg:text-[2.55rem] leading-[1.05] font-bold sm:whitespace-nowrap" style={{ color: '#0F4A2A' }}>
              <span aria-hidden className="text-[0.6em] mt-1" style={{ color: '#F2B630' }}>
                ✦
              </span>
              My Theme Studio
            </h2>
            <p className="mt-2 text-base sm:text-lg lg:text-xl leading-snug font-medium max-w-[360px]" style={{ color: '#3D4A41' }}>
              Make your little world as special as you are!
            </p>
          </div>
        </section>

        {loading ? (
          <p className="flex items-center gap-2 text-lg" role="status">
            <Loader2 className="animate-spin" size={20} aria-hidden /> Opening your worlds…
          </p>
        ) : error ? (
          <p className="rounded-2xl bg-rose-50 text-rose-800 px-4 py-3 font-semibold" role="alert">
            {error}
          </p>
        ) : (
          <>
            {/* Worlds */}
            <section aria-labelledby="worlds-heading">
              <h2 id="worlds-heading" className="text-2xl sm:text-[1.9rem] font-bold" style={{ color: '#0F4A2A' }}>
                Choose your world
              </h2>
              <div role="radiogroup" aria-labelledby="worlds-heading" onKeyDown={onKey} className="mt-3 grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                {WORLDS.map((w) => {
                  const on = w.live && picked === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-disabled={!w.live}
                      tabIndex={on ? 0 : -1}
                      onClick={() => choose(w)}
                      className="group relative text-left rounded-[22px] p-2 transition-transform enabled:hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-600/40"
                      style={{
                        background: '#FFFFFF',
                        border: on ? '3px solid #E8B53A' : '3px solid rgba(255,255,255,.95)',
                        boxShadow: on ? '0 10px 24px rgba(232,181,58,.28)' : CLAY,
                      }}
                    >
                      <span className="relative block overflow-hidden rounded-[16px]">
                        <img src={`/theme-studio/${w.id}.webp`} alt="" className={`w-full aspect-[342/110] object-cover ${w.live ? '' : 'saturate-[.75]'}`} />
                        {!w.live ? (
                          <span className="absolute top-2 right-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide shadow" style={{ background: 'rgba(255,255,255,.95)', color: '#5B1A86' }}>
                            Coming soon
                          </span>
                        ) : null}
                      </span>
                      <span className="flex items-start gap-2.5 px-2 pt-2.5">
                        <span className="text-2xl leading-none mt-0.5" aria-hidden>
                          {w.icon}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-xl font-bold leading-tight" style={{ color: '#12301E' }}>
                            {w.name}
                          </span>
                          <span className="block text-[15px] mt-0.5" style={{ color: '#3D4A41' }}>
                            {w.desc}
                          </span>
                        </span>
                        <span
                          aria-hidden
                          className="mt-0.5 w-7 h-7 rounded-full shrink-0 inline-flex items-center justify-center"
                          style={on ? { background: '#1F6230', color: '#FFFFFF' } : { border: '2px solid #9AA39C', background: w.live ? '#FFFFFF' : '#F1F1EF' }}
                        >
                          {on ? <Check size={17} strokeWidth={3.5} /> : null}
                        </span>
                      </span>
                      <span className="flex gap-2 px-2 pt-2.5 pb-1.5" aria-hidden>
                        {w.colors.map((c) => (
                          <span key={c} className="w-6 h-6 rounded-full" style={{ background: c, boxShadow: 'inset 0 -2px 0 rgba(0,0,0,.08)' }} />
                        ))}
                      </span>
                      <span className="sr-only">{w.live ? '' : ', coming soon'}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-[#E7DCE6]" />

            {/* Live preview */}
            <section aria-labelledby="preview-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="preview-heading" className="text-2xl sm:text-[1.9rem] font-bold" style={{ color: '#0F4A2A' }}>
                  Live preview
                </h2>
                <div role="radiogroup" aria-label="Preview size" className="hidden sm:flex rounded-full bg-white p-1 gap-1 shadow-sm border border-[#E7DCE6]">
                  {[
                    { v: false, label: 'Desktop', Icon: Monitor },
                    { v: true, label: 'Mobile', Icon: Smartphone },
                  ].map(({ v, label, Icon }) => (
                    <button
                      key={label}
                      type="button"
                      role="radio"
                      aria-checked={mobile === v}
                      onClick={() => setMobile(v)}
                      className="min-h-[40px] px-4 rounded-full inline-flex items-center gap-2 font-semibold"
                      style={mobile === v ? { background: GREEN_BTN, color: '#FFFFFF', boxShadow: BTN } : { color: '#12301E' }}
                    >
                      <Icon size={18} aria-hidden />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <Preview theme={picked} name={name} data={data} mobile={mobile} />
            </section>

            {saveError ? (
              <p className="rounded-2xl bg-rose-50 text-rose-800 px-4 py-3 font-semibold" role="alert">
                {saveError}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <Link to={back} className="min-h-[52px] rounded-2xl bg-white border-2 inline-flex items-center justify-center text-lg font-bold hover:bg-[#FBF7F0]" style={{ borderColor: '#D9D3C6', color: '#12301E' }}>
                Cancel
              </Link>
              <button
                type="button"
                onClick={() => void apply()}
                disabled={saving}
                className="min-h-[52px] rounded-2xl inline-flex items-center justify-center gap-2 text-lg font-bold text-white disabled:opacity-70"
                style={{ background: GREEN_BTN, boxShadow: '0 8px 18px rgba(31,98,48,.28)' }}
              >
                {saving ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <Check size={22} strokeWidth={3} aria-hidden />}
                Apply my theme
              </button>
            </div>
            <p className="flex items-center justify-center gap-2 text-[15px] text-center" style={{ color: '#5F6B62' }}>
              <Info size={17} aria-hidden className="shrink-0" />
              Your progress, Bible stars, badges and PLCC Bucks stay with you in every theme.
            </p>
          </>
        )}
      </div>

      {notice ? (
        <div role="status" className="fixed left-1/2 bottom-6 -translate-x-1/2 z-50 rounded-full bg-[#12301E] text-white px-5 py-3 text-base font-semibold shadow-xl">
          {notice}
        </div>
      ) : null}
    </div>
  );
}
