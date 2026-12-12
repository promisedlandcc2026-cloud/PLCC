/**
 * Event RSVPs → Manage Access (Dec 12 2026). Super Admin gives specific people View or Manage
 * access to one event's RSVP list. Church leaders already see every list.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, Loader2, PenLine, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { getAuthHeaders } from '../../lib/api';

type Level = 'view' | 'manage';
type Grant = { userId: string; level: Level; name: string; email?: string | null; role?: string | null };
type Person = { id: string; name: string; email?: string | null; role?: string | null };

const LEVELS: { value: Level; label: string; help: string; Icon: typeof Eye }[] = [
  { value: 'view', label: 'View', help: 'See the signups (read-only)', Icon: Eye },
  { value: 'manage', label: 'Manage', help: 'Also add, edit and remove signups', Icon: PenLine },
];

const roleLabel = (r?: string | null) =>
  r ? r.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';

export default function RsvpAccessDialog({
  eventId,
  eventName,
  listUrl,
  onClose,
}: {
  eventId: string;
  eventName: string;
  /** Staff link to this event's RSVP list, to send to people given access. */
  listUrl: string;
  onClose: () => void;
}) {
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [searching, setSearching] = useState(false);
  const [newLevel, setNewLevel] = useState<Level>('view');
  const [copied, setCopied] = useState(false);
  const searchSeq = useRef(0);

  const api = async (method: string, body?: unknown, qs = '') => {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/vault?resource=events&subResource=rsvp-access${qs}`, {
      method,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  };

  const loadGrants = async () => {
    try {
      const data = await api('GET', undefined, `&eventId=${encodeURIComponent(eventId)}`);
      setGrants(Array.isArray(data.grants) ? data.grants : []);
      setWarning(data.warning || null);
    } catch (err: any) {
      setError(err?.message || 'Could not load access');
      setGrants([]);
    }
  };

  useEffect(() => {
    void loadGrants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setPeople([]);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const t = window.setTimeout(async () => {
      try {
        const data = await api('GET', undefined, `&people=1&q=${encodeURIComponent(q)}`);
        if (seq === searchSeq.current) setPeople(Array.isArray(data.people) ? data.people : []);
      } catch {
        if (seq === searchSeq.current) setPeople([]);
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const grant = async (userId: string, level: Level) => {
    setBusyId(userId);
    setError(null);
    try {
      await api('POST', { eventId, userId, level });
      await loadGrants();
      setQuery('');
    } catch (err: any) {
      setError(err?.message || 'Could not give access');
    } finally {
      setBusyId(null);
    }
  };

  const revoke = async (g: Grant) => {
    if (!window.confirm(`Remove ${g.name}'s access to the ${eventName} RSVP list?`)) return;
    setBusyId(g.userId);
    setError(null);
    try {
      await api('DELETE', { eventId, userId: g.userId });
      setGrants((prev) => (prev || []).filter((x) => x.userId !== g.userId));
    } catch (err: any) {
      setError(err?.message || 'Could not remove access');
    } finally {
      setBusyId(null);
    }
  };

  const granted = new Set((grants || []).map((g) => g.userId));

  return (
    <div className="fixed inset-0 z-[170] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="rsvp-access-title">
      <div className="w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-black/[0.06]">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 shrink-0 rounded-xl bg-[#f6f1e6] text-[#1d372c] flex items-center justify-center">
              <ShieldCheck size={20} />
            </span>
            <div>
              <h3 id="rsvp-access-title" className="text-lg font-black text-[#0d1a14]">Manage Access</h3>
              <p className="text-xs text-gray-500 mt-0.5">Who can open the {eventName} RSVP list.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2.5 rounded-xl text-gray-400 hover:text-[#1d372c] min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          <p className="text-xs text-gray-600 bg-[#FAFAF8] border border-black/[0.05] rounded-xl px-3.5 py-2.5 leading-relaxed">
            Church leaders can already view every RSVP list, and Super Admins manage them all. Add people here to let
            someone else see this one event, or to let them add and edit its signups. Only Super Admins can archive
            or delete the whole RSVP.
          </p>

          {warning && <p className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-100 rounded-xl px-3.5 py-2.5">{warning}</p>}
          {error && <p role="alert" className="text-xs font-medium text-red-800 bg-red-50 border border-red-100 rounded-xl px-3.5 py-2.5">{error}</p>}

          {/* Add someone */}
          <div className="space-y-2.5">
            <p className="text-sm font-bold text-[#0d1a14]">Add a person</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Access level for new people">
              {LEVELS.map(({ value, label, help, Icon }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={newLevel === value}
                  onClick={() => setNewLevel(value)}
                  className={`text-left rounded-xl border px-3 py-2.5 min-h-[44px] ${
                    newLevel === value ? 'border-[#1d372c] bg-[#1d372c]/[0.04] ring-1 ring-[#1d372c]' : 'border-black/[0.1]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-bold text-[#0d1a14]"><Icon size={15} /> {label}</span>
                  <span className="block text-[11px] text-gray-500 mt-0.5">{help}</span>
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search members by name…"
                aria-label="Search members"
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-black/[0.1] bg-[#FAFAF8] text-sm outline-none focus:bg-white focus:border-[#1d372c]/30"
              />
            </div>
            {query.trim().length >= 2 && (
              <ul className="rounded-xl border border-black/[0.06] divide-y divide-black/[0.05] max-h-56 overflow-y-auto">
                {searching && !people.length ? (
                  <li className="px-3.5 py-3 text-sm text-gray-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Searching…</li>
                ) : people.length === 0 ? (
                  <li className="px-3.5 py-3 text-sm text-gray-500">No members found.</li>
                ) : (
                  people.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0d1a14] truncate">{p.name}</p>
                        <p className="text-[11px] text-gray-500 truncate">{[roleLabel(p.role), p.email].filter(Boolean).join(' · ')}</p>
                      </div>
                      {granted.has(p.id) ? (
                        <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1"><Check size={13} /> Has access</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void grant(p.id, newLevel)}
                          className="shrink-0 inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#1d372c] text-amber-50 text-xs font-bold disabled:opacity-50"
                        >
                          {busyId === p.id ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />}
                          Give {newLevel === 'manage' ? 'Manage' : 'View'}
                        </button>
                      )}
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          {/* Current access */}
          <div className="space-y-2.5">
            <p className="text-sm font-bold text-[#0d1a14]">People with access</p>
            {grants === null ? (
              <div className="py-6 flex justify-center"><Loader2 className="animate-spin text-[#1d372c]" size={22} /></div>
            ) : grants.length === 0 ? (
              <p className="text-sm text-gray-500">Nobody yet besides church leaders.</p>
            ) : (
              <ul className="rounded-xl border border-black/[0.06] divide-y divide-black/[0.05]">
                {grants.map((g) => (
                  <li key={g.userId} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0d1a14] truncate">{g.name}</p>
                      <p className="text-[11px] text-gray-500 truncate">{[roleLabel(g.role), g.email].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={g.level}
                        disabled={busyId === g.userId}
                        onChange={(e) => void grant(g.userId, e.target.value as Level)}
                        aria-label={`Access for ${g.name}`}
                        className="min-h-[38px] rounded-lg border border-black/[0.1] bg-white px-2 text-sm font-semibold text-[#0d1a14]"
                      >
                        <option value="view">View</option>
                        <option value="manage">Manage</option>
                      </select>
                      <button
                        type="button"
                        disabled={busyId === g.userId}
                        onClick={() => void revoke(g)}
                        className="inline-flex items-center justify-center min-h-[38px] w-[38px] rounded-lg border border-black/[0.1] text-gray-500 hover:text-red-700 hover:border-red-200 hover:bg-red-50 disabled:opacity-40"
                        aria-label={`Remove access for ${g.name}`}
                      >
                        {busyId === g.userId ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={15} />}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-black/[0.06] flex flex-col-reverse sm:flex-row gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(listUrl);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              } catch {
                setError('Could not copy the link.');
              }
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-black/[0.1] text-sm font-semibold text-[#0d1a14]"
          >
            {copied ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
            {copied ? 'Link copied' : 'Copy link to this list'}
          </button>
          <button type="button" onClick={onClose} className="flex-1 min-h-[44px] rounded-xl bg-[#1d372c] text-amber-50 text-sm font-bold">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
