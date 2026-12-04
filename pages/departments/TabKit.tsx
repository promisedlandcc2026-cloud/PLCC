import React, { createContext, useContext, useEffect, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';

/**
 * Dec 4 2026: links between related things in a department (an activity's attendance,
 * money request and announcement, and back). open() switches tab and can ask the new tab
 * to scroll to an item (focusId) or start something (take attendance, request money,
 * announce an activity).
 */
export type DeptIntent =
  | { kind: 'focus'; id: string }
  | { kind: 'take-attendance'; activityId: string }
  | { kind: 'request-money'; activityId: string }
  | { kind: 'announce'; activityId: string };
export type DeptTabKey = 'overview' | 'members' | 'activities' | 'attendance' | 'reports' | 'requisitions' | 'communication' | 'audit' | 'settings';
export type DeptNav = {
  visible: Set<string>;
  intent: DeptIntent | null;
  open: (tab: DeptTabKey, intent?: DeptIntent) => void;
  clearIntent: () => void;
};
export const DeptNavContext = createContext<DeptNav | null>(null);
export function useDeptNav(): DeptNav | null {
  return useContext(DeptNavContext);
}

/** Small link chip to a related item in another tab. */
export function RelatedLink({ icon, label, onClick, color }: { icon: React.ReactNode; label: string; onClick: () => void; color: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex max-w-full items-center gap-1.5 min-h-[34px] rounded-full border px-3 text-xs font-bold transition-colors hover:brightness-95"
      style={{ borderColor: `${color}33`, background: `${color}0d`, color }}
    >
      <span className="shrink-0" aria-hidden>{icon}</span>
      <span className="truncate">{label}</span>
      <ArrowUpRight size={12} className="shrink-0 opacity-60" aria-hidden />
    </button>
  );
}

/** Scroll to and briefly highlight the item another tab linked to. */
export function useFocusTarget(id: string) {
  const nav = useDeptNav();
  const ref = useRef<HTMLLIElement | null>(null);
  const focused = nav?.intent?.kind === 'focus' && nav.intent.id === id;
  const clearRef = useRef<(() => void) | undefined>(undefined);
  clearRef.current = nav?.clearIntent;
  // Runs once when this item becomes the target (not on every refresh of the page).
  useEffect(() => {
    if (!focused || !ref.current) return;
    ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const t = window.setTimeout(() => clearRef.current?.(), 2600);
    return () => window.clearTimeout(t);
  }, [focused]);
  return { ref, focused, ring: focused ? 'ring-2 ring-[#b8862f] ring-offset-2 transition-shadow' : '' };
}

/**
 * Shared layout for department tabs (Dec 4 2026 refactor): Activities, Attendance, Reports,
 * Requisitions, Announcements, Settings. One header style, a summary strip, the main
 * column, and a "How it works" side panel that fills the empty right side on computers
 * (it drops below the content on phones).
 */

export function TabLayout({
  color,
  icon,
  title,
  subtitle,
  action,
  stats,
  aside,
  children,
}: {
  color: string;
  icon: React.ReactNode;
  title: string;
  subtitle: React.ReactNode;
  action?: React.ReactNode;
  stats?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="pb-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className="h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center"
            style={{ background: `${color}14`, color }}
            aria-hidden
          >
            {icon}
          </span>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#0d1a14]">{title}</h2>
            <p className="mt-0.5 text-sm text-gray-500 max-w-2xl">{subtitle}</p>
          </div>
        </div>
        {action ? <div className="shrink-0 sm:pl-4">{action}</div> : null}
      </header>

      {stats ? <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">{stats}</div> : null}

      <div className={`mt-6 grid gap-6 ${aside ? 'lg:grid-cols-[minmax(0,1fr)_300px]' : ''}`}>
        <div className="min-w-0">{children}</div>
        {aside ? <aside className="space-y-4 self-start">{aside}</aside> : null}
      </div>
    </div>
  );
}

/** Coloured main button used in every tab header. */
export function PrimaryAction({
  color,
  icon,
  label,
  onClick,
}: {
  color: string;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full sm:w-auto min-h-[46px] px-5 rounded-2xl text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm hover:brightness-110 active:brightness-95 transition"
      style={{ background: color }}
    >
      {icon} {label}
    </button>
  );
}

/** One number in the summary strip. */
export function StatTile({
  label,
  value,
  hint,
  color,
  highlight,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  color?: string;
  /** Draw attention (e.g. something waiting for action). */
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(13,26,20,0.04)] ${highlight ? 'border-amber-200 bg-amber-50/60' : 'border-gray-100'}`}
    >
      <p className="text-[11px] font-black uppercase tracking-wider text-gray-400">{label}</p>
      <p className="mt-1 text-xl sm:text-2xl font-black tabular-nums truncate" style={{ color: color || '#0d1a14' }}>
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-gray-400 truncate">{hint}</p> : null}
    </div>
  );
}

/** Small uppercase heading above a list, with a count. */
export function SectionHeading({ title, count, tone }: { title: string; count?: number; tone?: 'warn' | 'muted' }) {
  return (
    <h3
      className={`flex items-center gap-2 text-xs font-black uppercase tracking-wider ${tone === 'warn' ? 'text-amber-700' : 'text-gray-500'}`}
    >
      {tone === 'warn' ? <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden /> : null}
      {title}
      {count != null ? (
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-black text-gray-500 tabular-nums">{count}</span>
      ) : null}
    </h3>
  );
}

/** Friendly empty state, with the main action inside when the person can act. */
export function EmptyState({
  color,
  icon,
  title,
  text,
  action,
}: {
  color: string;
  icon: React.ReactNode;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-10 text-center">
      <span
        className="mx-auto h-16 w-16 rounded-3xl flex items-center justify-center"
        style={{ background: `${color}14`, color }}
        aria-hidden
      >
        {icon}
      </span>
      <p className="mt-4 text-lg font-black text-[#0d1a14]">{title}</p>
      <p className="mt-1 text-sm text-gray-500 max-w-sm mx-auto">{text}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

/** Side panel card: "How it works" steps. */
export function StepsCard({ title, steps, color }: { title: string; steps: string[]; color: string }) {
  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-[0_1px_2px_rgba(13,26,20,0.04)]">
      <h3 className="text-sm font-black text-[#0d1a14]">{title}</h3>
      <ol className="mt-3 space-y-3">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-3 text-sm text-gray-600">
            <span
              className="h-6 w-6 shrink-0 rounded-full flex items-center justify-center text-[11px] font-black text-white"
              style={{ background: color }}
              aria-hidden
            >
              {i + 1}
            </span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Side panel card: a short note (privacy, tips, shortcuts). */
export function NoteCard({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex gap-3 rounded-3xl bg-[#f1efe8] p-4 text-xs leading-relaxed text-gray-600">
      <span className="shrink-0 mt-0.5 text-[#7a5c1e]" aria-hidden>
        {icon}
      </span>
      <div>{children}</div>
    </section>
  );
}
