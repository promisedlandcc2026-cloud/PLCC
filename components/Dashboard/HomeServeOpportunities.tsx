import React, { useEffect, useState } from 'react';
import { ChevronRight, HandHeart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchWithTimeout, getAuthHeaders } from '../../lib/api';

type Opportunity = {
  id: string;
  title: string;
  remainingSlots?: number | null;
  starts_at?: string | null;
};

const servePath = '/events/serve';
const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'Africa/Kampala' });

export default function HomeServeOpportunities({ userId }: { userId: string }) {
  const [opportunities, setOpportunities] = useState<Opportunity[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const headers = await getAuthHeaders();
        if (cancelled) return;
        const response = await fetchWithTimeout(
          '/api/vault?resource=events&subResource=serve&filter=upcoming',
          { headers },
          10000,
        );
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error('Could not load Serve opportunities');
        if (cancelled) return;
        const rows: Opportunity[] = Array.isArray(data.opportunities) ? data.opportunities : [];
        setOpportunities(rows.filter((row) => row.remainingSlots == null || row.remainingSlots > 0).slice(0, 3));
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [userId]);

  return (
    <section aria-labelledby="home-serve-title" className="rounded-2xl border border-[#e0ded3] bg-[#fffcf6] p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7ebdc] text-[#173527]">
          <HandHeart size={20} aria-hidden />
        </div>
        <h2 id="home-serve-title" className="text-lg font-bold text-[#102b1b]">Find a place to serve</h2>
      </div>
      {opportunities?.length ? (
        <ul className="mt-3 divide-y divide-[#e8e3d7]">
          {opportunities.map((opportunity) => {
            const date = opportunity.starts_at ? new Date(opportunity.starts_at) : null;
            const when = date && Number.isFinite(date.getTime()) ? dateFormat.format(date) : null;
            const slots = opportunity.remainingSlots;
            return (
              <li key={opportunity.id}>
                <Link to={`${servePath}?id=${encodeURIComponent(opportunity.id)}`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 py-2 hover:bg-[#f1f2e9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-burgundy">
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-semibold text-[#173527]">{opportunity.title}</span>
                    {(when || slots != null) && <span className="block text-xs text-gray-600">{[when, slots == null ? null : `${slots} ${slots === 1 ? 'spot' : 'spots'} left`].filter(Boolean).join(' · ')}</span>}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-[#173527]" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-gray-600">
          {failed ? 'Couldn’t load upcoming opportunities.' : opportunities ? 'No upcoming volunteer openings.' : 'Loading upcoming opportunities…'}
        </p>
      )}
      <Link to={servePath} className="mt-2 inline-flex min-h-11 items-center rounded-lg text-sm font-bold text-burgundy hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-burgundy">
        View all Serve opportunities
      </Link>
    </section>
  );
}
