import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  Gift,
  Headphones,
  Layers,
  Loader2,
  Mail,
  MoreHorizontal,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Settings,
  Share2,
  Star,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  Video,
  X,
  AlertCircle,
  type LucideIcon,
} from 'lucide-react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { fetchWithTimeout, getAuthHeaders, isAbortOrTimeoutError } from '../../lib/api';
import Toast from '../../components/common/Toast';
import VideoPlayer from '../../components/Video/VideoPlayer';
import { useNav } from '../../App';
import { canUseNativeShare } from '../../api/_utils/communityFeedMentions';
import {
  HOWTO_CATEGORIES,
  DEFAULT_HOWTO_CATEGORY,
  canEditHowTo,
  canViewHowToDcb,
  isHowToLive,
  normalizeHowToCategory,
  youtubeIdFromUrl,
  type HowToCategoryKey,
} from '../../lib/howtoCategories';

/**
 * PLCC ONE — How To (Dec 9, 2026 redesign).
 * Step-by-step video guides. Scheduled YouTube videos show "Coming soon"
 * with their go-live time until then, so nobody hits "Video unavailable".
 */

type HowToVideo = {
  id: string;
  title: string;
  description: string | null;
  video_url: string;
  thumbnail_url: string;
  category?: string | null;
  provider: 'youtube' | 'vimeo' | 'direct' | 'other' | null;
  available_at?: string | null;
  episode?: number | null;
  featured?: boolean | null;
  duration?: string | null;
  created_at?: string;
};

type FormState = {
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  category: HowToCategoryKey;
  episode: string;
  duration: string;
  availableAt: string; // datetime-local value
  featured: boolean;
};

const emptyForm: FormState = {
  title: '',
  description: '',
  videoUrl: '',
  thumbnailUrl: '',
  category: DEFAULT_HOWTO_CATEGORY,
  episode: '',
  duration: '',
  availableAt: '',
  featured: false,
};

const CATEGORY_ICONS: Record<HowToCategoryKey, LucideIcon> = {
  'getting-started': UserPlus,
  profile: UserRound,
  tribes: Users,
  'ka-link': Video,
  giving: Gift,
  events: CalendarDays,
  account: Settings,
  dcb: Layers,
};

function buildShareUrl(videoId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin.replace(/\/$/, '') : '';
  return `${origin}/#/how-to?v=${encodeURIComponent(videoId)}`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function thumbFor(v: Pick<HowToVideo, 'thumbnail_url' | 'video_url'>): string | null {
  if (v.thumbnail_url) return v.thumbnail_url;
  const yt = youtubeIdFromUrl(v.video_url);
  return yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : null;
}

/** "Thu, Dec 10 · 9:00 AM" in the viewer's own time zone. */
function goLiveLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
}

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Episodes first (1, 2, 3…), then newest. */
function byEpisode(a: HowToVideo, b: HowToVideo): number {
  const ea = a.episode ?? Number.MAX_SAFE_INTEGER;
  const eb = b.episode ?? Number.MAX_SAFE_INTEGER;
  if (ea !== eb) return ea - eb;
  return String(b.created_at || '').localeCompare(String(a.created_at || ''));
}

/** Matches the server's HOWTO_PUBLIC_CATEGORIES. */
const HOWTO_PUBLIC_KEYS: HowToCategoryKey[] = ['getting-started', 'account'];

const Thumb: React.FC<{ v: HowToVideo; live: boolean; big?: boolean }> = ({ v, live, big }) => {
  const [broken, setBroken] = useState(false);
  const src = thumbFor(v);
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-[#0f3a28]">
      {src && !broken ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-start justify-center bg-gradient-to-br from-[#0b2e20] via-[#14492f] to-[#1f5a39] px-5 pb-10 pt-4">
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#e9cf8f]">PLCC ONE</span>
          <span className={`mt-1 font-extrabold leading-tight text-white ${big ? 'text-2xl' : 'text-lg'} line-clamp-2`}>
            {v.title}
          </span>
        </div>
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" aria-hidden />
      {live ? (
        <span className="absolute inset-0 grid place-items-center">
          <span
            className={`grid place-items-center rounded-full bg-white/95 text-[#0f3a28] shadow-lg transition-transform group-hover:scale-110 ${big ? 'h-16 w-16' : 'h-12 w-12'}`}
          >
            <PlayCircle size={big ? 34 : 26} strokeWidth={1.8} />
          </span>
        </span>
      ) : (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[#C9A35A] px-3 py-1 text-xs font-bold text-[#1a1a1a] shadow">
          <Clock size={13} /> Coming soon
        </span>
      )}
      {v.episode ? (
        <span className="absolute bottom-3 left-3 rounded-full border border-[#e9cf8f]/70 bg-black/50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#f3dfa8]">
          Episode {String(v.episode).padStart(2, '0')}
        </span>
      ) : null}
      {v.duration ? (
        <span className="absolute bottom-3 right-3 rounded-md bg-black/75 px-2 py-0.5 text-xs font-bold text-white">{v.duration}</span>
      ) : null}
    </div>
  );
};

const HowToVideosPage: React.FC = () => {
  const { userRole } = useNav();
  const [isPublic, setIsPublic] = useState(false);
  const navigate = useNavigate();
  const canSeeDcb = canViewHowToDcb(userRole);
  const [serverCanEdit, setServerCanEdit] = useState<boolean | null>(null);
  const canEdit = serverCanEdit ?? canEditHowTo(userRole);
  const [scheduleReady, setScheduleReady] = useState(true);
  const categories = useMemo(
    () =>
      HOWTO_CATEGORIES.filter((c) => !c.financeOnly || canSeeDcb).filter(
        (c) => !isPublic || HOWTO_PUBLIC_KEYS.includes(c.key)
      ),
    [canSeeDcb, isPublic]
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const [videos, setVideos] = useState<HowToVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | HowToCategoryKey>('all');
  const [active, setActive] = useState<HowToVideo | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HowToVideo | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Flip "Coming soon" to playable on its own when the go-live time passes.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const fetchVideos = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetchWithTimeout('/api/vault?resource=howto-videos', { headers }, 55_000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not load the How To videos.');
      setVideos((data.videos || []) as HowToVideo[]);
      if (typeof data.canEdit === 'boolean') setServerCanEdit(data.canEdit);
      if (typeof data.scheduleReady === 'boolean') setScheduleReady(data.scheduleReady);
      setIsPublic(data.isPublic === true);
    } catch (err: any) {
      setVideos([]);
      setLoadError(
        isAbortOrTimeoutError(err)
          ? 'This is taking longer than usual. Tap Try again.'
          : err?.message || 'Could not load the How To videos.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchVideos();
  }, [fetchVideos]);

  const live = useCallback((v: HowToVideo) => isHowToLive(v.available_at, now), [now]);

  // A video whose go-live time has passed but whose link was hidden needs a fresh load.
  useEffect(() => {
    if (videos.some((v) => live(v) && !v.video_url)) void fetchVideos();
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep link: /help/how-to-videos?v=<id>
  useEffect(() => {
    const id = (searchParams.get('v') || '').trim();
    if (!id || loading) return;
    const match = videos.find((v) => v.id === id);
    if (match && live(match)) setActive(match);
  }, [loading, videos, searchParams, live]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return videos
      .filter((v) => normalizeHowToCategory(v.category) !== 'dcb' || canSeeDcb)
      .filter((v) => filter === 'all' || normalizeHowToCategory(v.category) === filter)
      .filter((v) => !q || v.title.toLowerCase().includes(q) || (v.description || '').toLowerCase().includes(q))
      .sort(byEpisode);
  }, [videos, search, filter, canSeeDcb]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0 };
    for (const v of videos) {
      const k = normalizeHowToCategory(v.category);
      if (k === 'dcb' && !canSeeDcb) continue;
      c.all += 1;
      c[k] = (c[k] || 0) + 1;
    }
    return c;
  }, [videos, canSeeDcb]);

  const featured = useMemo(() => {
    if (filter !== 'all' || search.trim()) return [];
    const picked = visible.filter((v) => v.featured);
    return (picked.length ? picked : visible).slice(0, 2);
  }, [visible, filter, search]);

  const series = useMemo(() => videos.filter((v) => v.episode).sort(byEpisode), [videos]);

  const sections = useMemo(
    () =>
      categories
        .map((meta) => ({ meta, items: visible.filter((v) => normalizeHowToCategory(v.category) === meta.key) }))
        .filter((s) => s.items.length > 0),
    [categories, visible]
  );

  const openVideo = (v: HowToVideo) => {
    setMenuFor(null);
    if (!live(v)) {
      setToast({ message: `This video goes live ${goLiveLabel(String(v.available_at))}.`, type: 'success' });
      return;
    }
    setActive(v);
    const next = new URLSearchParams(searchParams);
    next.set('v', v.id);
    setSearchParams(next, { replace: true });
  };

  const closeVideo = () => {
    setActive(null);
    const next = new URLSearchParams(searchParams);
    next.delete('v');
    setSearchParams(next, { replace: true });
  };

  const share = async (v: HowToVideo) => {
    setMenuFor(null);
    const url = buildShareUrl(v.id);
    if (typeof navigator !== 'undefined' && canUseNativeShare(navigator)) {
      try {
        await navigator.share({ title: v.title, text: `PLCC ONE How To: ${v.title}`, url });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    const ok = await copyText(url);
    setToast(ok ? { message: 'Link copied — ready to share', type: 'success' } : { message: 'Could not copy the link', type: 'error' });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, category: filter === 'all' ? DEFAULT_HOWTO_CATEGORY : filter });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (v: HowToVideo) => {
    setMenuFor(null);
    setEditing(v);
    setForm({
      title: v.title,
      description: v.description || '',
      videoUrl: v.video_url,
      thumbnailUrl: v.thumbnail_url,
      category: normalizeHowToCategory(v.category),
      episode: v.episode ? String(v.episode) : '',
      duration: v.duration || '',
      availableAt: toLocalInput(v.available_at),
      featured: Boolean(v.featured),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const remove = async (v: HowToVideo) => {
    setMenuFor(null);
    if (!window.confirm(`Remove “${v.title}” from How To?`)) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/vault?resource=howto-videos&id=${encodeURIComponent(v.id)}`, { method: 'DELETE', headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not remove that video.');
      setVideos((prev) => prev.filter((x) => x.id !== v.id));
      setToast({ message: 'Video removed', type: 'success' });
    } catch (err: any) {
      setToast({ message: err?.message || 'Could not remove that video.', type: 'error' });
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const yt = youtubeIdFromUrl(form.videoUrl);
      const thumbnailUrl = form.thumbnailUrl.trim() || (yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : '');
      if (!thumbnailUrl) throw new Error('Paste a YouTube link (the picture fills in by itself) or add a picture link.');
      const episode = form.episode.trim() ? Number(form.episode) : null;
      if (episode !== null && (!Number.isInteger(episode) || episode < 1)) throw new Error('Episode must be a whole number like 1, 2, 3.');
      const payload: Record<string, unknown> = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        videoUrl: form.videoUrl.trim(),
        thumbnailUrl,
        category: form.category,
      };
      if (scheduleReady) {
        payload.episode = episode;
        payload.duration = form.duration.trim() || null;
        payload.featured = form.featured;
        payload.availableAt = form.availableAt ? new Date(form.availableAt).toISOString() : null;
      }
      const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
      const res = editing
        ? await fetch(`/api/vault?resource=howto-videos&id=${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify(payload),
          })
        : await fetch('/api/vault?resource=howto-videos', { method: 'POST', headers, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || data?.details || 'Could not save that video.');
      setFormOpen(false);
      setToast({ message: editing ? 'Video updated' : 'Video added', type: 'success' });
      await fetchVideos();
    } catch (err: any) {
      setFormError(err?.message || 'Could not save that video.');
    } finally {
      setSubmitting(false);
    }
  };

  const VideoCard: React.FC<{ v: HowToVideo; big?: boolean }> = ({ v, big }) => {
    const isLive = live(v);
    return (
      <article className="group relative">
        <button type="button" onClick={() => openVideo(v)} className="block w-full text-left" aria-label={isLive ? `Play ${v.title}` : `${v.title} — coming soon`}>
          <Thumb v={v} live={isLive} big={big} />
        </button>
        <div className="mt-3 flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <button type="button" onClick={() => openVideo(v)} className="text-left">
              <h3 className={`font-bold leading-snug text-[#14261c] ${big ? 'text-base sm:text-lg' : 'text-[15px]'} line-clamp-2`}>{v.title}</h3>
            </button>
            <p className="mt-0.5 text-sm text-stone-500">
              {[v.episode ? `Episode ${String(v.episode).padStart(2, '0')}` : null, v.duration].filter(Boolean).join(' • ')}
              {!isLive && v.available_at ? (
                <span className="font-semibold text-[#8a6a1f]">{v.episode || v.duration ? ' • ' : ''}Goes live {goLiveLabel(v.available_at)}</span>
              ) : null}
            </p>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuFor(menuFor === v.id ? null : v.id)}
              aria-label="More options"
              className="grid h-9 w-9 place-items-center rounded-full text-stone-500 hover:bg-stone-100"
            >
              <MoreHorizontal size={20} />
            </button>
            {menuFor === v.id ? (
              <div className="absolute right-0 top-10 z-20 w-44 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 text-sm shadow-xl">
                <button type="button" onClick={() => void share(v)} className="flex w-full items-center gap-2 px-3 py-2.5 hover:bg-stone-50">
                  <Share2 size={16} /> Share
                </button>
                {canEdit ? (
                  <>
                    <button type="button" onClick={() => openEdit(v)} className="flex w-full items-center gap-2 px-3 py-2.5 hover:bg-stone-50">
                      <Pencil size={16} /> Edit
                    </button>
                    <button type="button" onClick={() => void remove(v)} className="flex w-full items-center gap-2 px-3 py-2.5 text-rose-700 hover:bg-rose-50">
                      <Trash2 size={16} /> Remove
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </article>
    );
  };

  const activeYt = active ? youtubeIdFromUrl(active.video_url) : null;

  return (
    <div className="mx-auto w-full max-w-[1280px] px-3 pb-16 pt-3 sm:px-6" onClick={() => menuFor && setMenuFor(null)}>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-[#0f3a28] shadow-lg">
        <picture>
          <source media="(min-width: 768px)" srcSet="/howto-hero.jpg" />
          <img src="/howto-hero-sm.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-[70%_center]" />
        </picture>
        <span className="absolute inset-0 bg-gradient-to-r from-[#08291b] via-[#0b3322]/85 to-transparent md:via-[#0b3322]/70" aria-hidden />
        <div className="relative flex min-h-[210px] flex-col justify-center gap-4 px-5 py-8 sm:min-h-[260px] sm:px-10">
          <div className="flex items-center gap-4">
            <span className="hidden h-14 w-16 place-items-center rounded-xl border-[3px] border-[#C9A35A] text-[#C9A35A] sm:grid">
              <PlayCircle size={30} />
            </span>
            <div>
              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl">How To</h1>
              <p className="mt-1 text-base italic text-white/90 sm:text-2xl">Step-by-step guides for PLCC ONE</p>
              <span className="mt-3 block h-1 w-40 rounded-full bg-gradient-to-r from-[#C9A35A] to-transparent sm:w-64" aria-hidden />
            </div>
          </div>
          <div className="flex max-w-xl flex-wrap items-center gap-2">
            <label className="relative min-w-[220px] flex-1">
              <span className="sr-only">Search the guides</span>
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search the guides…"
                className="h-12 w-full rounded-xl border-0 bg-white/95 pl-10 pr-3 text-[15px] text-[#14261c] shadow placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#C9A35A]"
              />
            </label>
            {canEdit ? (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#C9A35A] px-4 font-bold text-[#1a1a1a] shadow hover:brightness-105"
              >
                <Plus size={18} /> Add video
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {isPublic ? (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#C9A35A]/40 bg-[#fbf5e6] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[#3d3420]">
            <strong className="text-[#14261c]">Can’t get in yet?</strong> These videos show how to create your account and sign in. Sign in to see every guide.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-[#0f3a28] px-5 font-bold text-white"
          >
            Sign in or create account
          </button>
        </div>
      ) : null}

      {/* Sections */}
      <nav aria-label="Guide sections" className="-mx-3 mt-5 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
        <div className="flex gap-2.5">
          {[{ key: 'all' as const, label: 'All Tutorials', Icon: PlayCircle }, ...categories.map((c) => ({ key: c.key, label: c.label, Icon: CATEGORY_ICONS[c.key] }))].map(
            ({ key, label, Icon }) => {
              const on = filter === key;
              const n = counts[key] || 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  aria-pressed={on}
                  className={`flex min-w-[112px] shrink-0 lg:min-w-0 lg:flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-3.5 text-center transition ${
                    on ? 'border-transparent bg-[#0f3a28] text-white shadow-md' : 'border-stone-200 bg-white text-[#14261c] hover:border-[#C9A35A]/60'
                  }`}
                >
                  <Icon size={26} strokeWidth={1.7} className={on ? 'text-white' : 'text-[#0f3a28]'} />
                  <span className="text-sm font-bold leading-tight">{label}</span>
                  {n ? <span className={`text-[11px] ${on ? 'text-white/75' : 'text-stone-400'}`}>{n} video{n === 1 ? '' : 's'}</span> : null}
                </button>
              );
            }
          )}
        </div>
      </nav>

      <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="min-w-0 space-y-10">
          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-3xl border border-stone-200 bg-white py-16 text-stone-500">
              <Loader2 className="animate-spin" size={20} /> Loading guides…
            </div>
          ) : loadError ? (
            <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
              <p className="flex items-center gap-2 font-semibold">
                <AlertCircle size={18} /> {loadError}
              </p>
              <button type="button" onClick={() => void fetchVideos()} className="mt-3 rounded-lg bg-rose-700 px-4 py-2 text-sm font-bold text-white">
                Try again
              </button>
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
              <PlayCircle size={40} className="mx-auto text-[#C9A35A]" />
              <h2 className="mt-3 text-lg font-bold text-[#14261c]">{search ? 'No guides match that search' : 'Guides are on the way'}</h2>
              <p className="mt-1 text-sm text-stone-500">
                {search ? 'Try a different word.' : 'New step-by-step videos for this section will appear here.'}
              </p>
              {canEdit && !search ? (
                <button type="button" onClick={openCreate} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0f3a28] px-4 py-2.5 font-bold text-white">
                  <Plus size={18} /> Add the first video
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {featured.length ? (
                <section>
                  <div className="mb-4 flex items-center gap-3">
                    <span className="h-7 w-1.5 rounded-full bg-[#C9A35A]" aria-hidden />
                    <h2 className="text-xl font-extrabold text-[#14261c] sm:text-2xl">Featured Tutorials</h2>
                  </div>
                  <div className="grid gap-6 sm:grid-cols-2">
                    {featured.map((v) => (
                      <VideoCard key={v.id} v={v} big />
                    ))}
                  </div>
                </section>
              ) : null}

              {sections.map(({ meta, items }) => {
                const Icon = CATEGORY_ICONS[meta.key];
                const rest = featured.length ? items.filter((v) => !featured.some((f) => f.id === v.id)) : items;
                if (!rest.length) return null;
                return (
                  <section key={meta.key}>
                    <div className="mb-4 flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#EEF3EF] text-[#0f3a28]">
                        <Icon size={20} />
                      </span>
                      <div>
                        <h2 className="text-lg font-extrabold text-[#14261c]">{meta.label}</h2>
                        <p className="text-sm text-stone-500">{meta.blurb}</p>
                      </div>
                    </div>
                    <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                      {rest.map((v) => (
                        <VideoCard key={v.id} v={v} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </>
          )}
        </main>

        <aside className="space-y-5">
          {series.length ? (
            <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
              <div className="flex items-center gap-2.5 border-b border-stone-100 bg-[#faf6ec] px-5 py-4">
                <Layers size={22} className="text-[#0f3a28]" />
                <h2 className="text-lg font-extrabold text-[#14261c]">Tutorial Series</h2>
              </div>
              <ol className="divide-y divide-stone-100">
                {series.map((v) => {
                  const isLive = live(v);
                  return (
                    <li key={v.id}>
                      <button type="button" onClick={() => openVideo(v)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-stone-50">
                        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${isLive ? 'bg-[#0f3a28] text-white' : 'bg-[#C9A35A]/20 text-[#8a6a1f]'}`}>
                          {isLive ? <PlayCircle size={18} /> : <Clock size={16} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold leading-snug text-[#14261c]">
                            Episode {String(v.episode).padStart(2, '0')} – {v.title.replace(/^how to\s+/i, '')}
                          </span>
                          {!isLive && v.available_at ? <span className="text-xs text-[#8a6a1f]">Goes live {goLiveLabel(v.available_at)}</span> : null}
                        </span>
                        <ChevronRight size={18} className="shrink-0 text-stone-400" />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}

          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2.5 text-lg font-extrabold text-[#14261c]">
              <Headphones size={22} className="text-[#0f3a28]" /> Need help?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">Still stuck after watching? Send us a note and the PLCC team will help you.</p>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0f3a28] font-bold text-white hover:bg-[#0b2e20]"
            >
              <Mail size={18} /> Contact support
            </button>
          </section>
        </aside>
      </div>

      {/* Player */}
      {active ? (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 p-3 sm:p-6" onClick={closeVideo} role="dialog" aria-modal="true" aria-label={active.title}>
          <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#e9cf8f]">
                  PLCC ONE How To{active.episode ? ` · Episode ${String(active.episode).padStart(2, '0')}` : ''}
                </p>
                <h2 className="mt-1 text-lg font-bold leading-snug text-white sm:text-xl">{active.title}</h2>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => void share(active)} aria-label="Share" className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25">
                  <Share2 size={19} />
                </button>
                <button type="button" onClick={closeVideo} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25">
                  <X size={22} />
                </button>
              </div>
            </div>
            <div className="aspect-video overflow-hidden rounded-2xl bg-black shadow-2xl">
              {activeYt ? (
                <iframe
                  title={active.title}
                  src={`https://www.youtube-nocookie.com/embed/${activeYt}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="h-full w-full"
                />
              ) : (
                <VideoPlayer
                  source={{ id: active.id, title: active.title, type: active.provider === 'vimeo' ? 'Vimeo' : 'Custom', url: active.video_url }}
                />
              )}
            </div>
            {active.description ? <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-white/85">{active.description}</p> : null}
          </div>
        </div>
      ) : null}

      {/* Add / edit (admins) */}
      {formOpen ? (
        <div className="fixed inset-0 z-[310] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={() => setFormOpen(false)}>
          <form
            onSubmit={submit}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#14261c]">{editing ? 'Edit video' : 'Add a How To video'}</h2>
              <button type="button" onClick={() => setFormOpen(false)} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full hover:bg-stone-100">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4 text-sm">
              <Field label="YouTube link">
                <input required type="url" value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://youtu.be/…" className={inputCls} />
              </Field>
              <Field label="Title">
                <input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="How to create your PLCC ONE account" className={inputCls} />
              </Field>
              <Field label="Section">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: normalizeHowToCategory(e.target.value) })} className={inputCls}>
                  {categories.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              {scheduleReady ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Episode (optional)">
                      <input inputMode="numeric" value={form.episode} onChange={(e) => setForm({ ...form, episode: e.target.value.replace(/[^\d]/g, '') })} placeholder="1" className={inputCls} />
                    </Field>
                    <Field label="Length (optional)">
                      <input maxLength={12} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="3:10" className={inputCls} />
                    </Field>
                  </div>
                  <Field label="Goes live (for scheduled YouTube videos)" hint="Leave empty if the video is already public. Until this time members see “Coming soon”.">
                    <input type="datetime-local" value={form.availableAt} onChange={(e) => setForm({ ...form, availableAt: e.target.value })} className={inputCls} />
                  </Field>
                  <label className="flex items-center gap-3 rounded-xl border border-stone-200 px-3 py-3">
                    <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} className="h-5 w-5 accent-[#0f3a28]" />
                    <span className="flex items-center gap-1.5 font-semibold text-[#14261c]">
                      <Star size={16} className="text-[#C9A35A]" /> Show in Featured Tutorials
                    </span>
                  </label>
                </>
              ) : (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Episode numbers, go-live times and Featured need one database update first (howto_videos_schedule.sql).
                </p>
              )}
              <Field label="Short description (optional)">
                <textarea rows={3} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Picture link (optional)" hint="Leave empty to use the YouTube thumbnail.">
                <input type="url" value={form.thumbnailUrl} onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })} className={inputCls} />
              </Field>
              {formError ? (
                <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-rose-800" role="alert">
                  <AlertCircle size={16} /> {formError}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={submitting}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0f3a28] font-bold text-white disabled:opacity-60"
              >
                {submitting ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} {editing ? 'Save changes' : 'Add video'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {toast ? <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} /> : null}
    </div>
  );
};

const inputCls =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-[15px] text-[#14261c] focus:border-[#0f3a28] focus:outline-none focus:ring-2 focus:ring-[#0f3a28]/20';

const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <label className="block">
    <span className="mb-1 block font-semibold text-[#14261c]">{label}</span>
    {children}
    {hint ? <span className="mt-1 block text-xs text-stone-500">{hint}</span> : null}
  </label>
);

/**
 * /how-to — open to everyone (Dec 9). Signed-in members are sent to the full
 * library inside Canaan; visitors get the sign-up and sign-in sections.
 */
export const PublicHowToPage: React.FC = () => {
  const { isAuthenticated } = useNav();
  const location = useLocation();
  if (isAuthenticated) return <Navigate to={`/help/how-to-videos${location.search}`} replace />;
  return (
    <div className="min-h-screen bg-[#f6f3ec]">
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#0f3a28] px-4 py-3 text-white shadow sm:px-8">
        <a href="#/login" className="flex items-center gap-2.5">
          <img src="/favicon.png" alt="" className="h-9 w-9 rounded-full bg-white/10 object-contain" />
          <span className="text-lg font-extrabold tracking-tight">
            PLCC <span className="text-[#C9A35A]">ONE</span>
          </span>
        </a>
        <a href="#/login" className="rounded-xl bg-[#C9A35A] px-4 py-2 text-sm font-bold text-[#1a1a1a]">
          Sign in
        </a>
      </header>
      <HowToVideosPage />
    </div>
  );
};

export default HowToVideosPage;
