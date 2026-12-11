/**
 * "Who else is coming?" (Dec 11 2026): when a simple sign-up says more than one person is coming,
 * the names of the others are required, each marked church member or visitor.
 * Saved on the sign-up's notes as one readable line, so Event RSVPs and the export show it.
 */
export type PartyKind = 'member' | 'visitor';
export type PartyPerson = { name: string; kind: PartyKind };

export const PARTY_MAX = 30;
export const PARTY_NOTE_PREFIX = 'Also coming:';

/** Check the list against the headcount. Staff adding sign-ups may skip it. */
export function cleanParty(raw: unknown, headcount: number): { ok: true; value: PartyPerson[] } | { ok: false; error: string } {
  const need = Math.max(0, Math.min(PARTY_MAX, Math.floor(headcount) - 1));
  const list = (Array.isArray(raw) ? raw : []).slice(0, PARTY_MAX).map((p: any) => ({
    name: String(p?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
    kind: (p?.kind === 'visitor' ? 'visitor' : 'member') as PartyKind,
  }));
  if (!need) return { ok: true, value: [] };
  if (list.length < need || list.slice(0, need).some((p) => p.name.length < 2)) {
    return { ok: false, error: need === 1 ? 'Please add the name of the other person coming.' : `Please add the names of the other ${need} people coming.` };
  }
  return { ok: true, value: list.slice(0, need) };
}

/** "Also coming: Mary N (church member); John K (visitor)" */
export function partyNote(party: PartyPerson[]): string {
  if (!party.length) return '';
  return `${PARTY_NOTE_PREFIX} ${party.map((p) => `${p.name} (${p.kind === 'visitor' ? 'visitor' : 'church member'})`).join('; ')}`;
}
