/**
 * Per-event RSVP access (Dec 12 2026): a Super Admin gives specific people View or Manage
 * access to ONE event's RSVP list (Event RSVPs → Manage Access).
 *   view   — see that event's signups (read-only)
 *   manage — also add, edit and remove signups for that event
 * Church leaders (RSVP_LEADER_VIEW_ROLES) still view every list; Super Admin still manages all,
 * and only Super Admin archives / deletes a whole RSVP or changes access.
 * Table: event_rsvp_access (supabase/migrations/event_rsvp_access.sql). Missing table = no grants.
 */

export type RsvpAccessLevel = 'view' | 'manage';

export function isRsvpAccessLevel(v: unknown): v is RsvpAccessLevel {
  return v === 'view' || v === 'manage';
}

/** Combine role and grant into what the viewer may do on this event's list. */
export function rsvpViewerRights(opts: {
  role: string | null | undefined;
  isLeader: boolean;
  grant: RsvpAccessLevel | null;
}) {
  const superAdmin = String(opts.role || '').toUpperCase() === 'SUPER_ADMIN';
  return {
    canView: superAdmin || opts.isLeader || opts.grant === 'view' || opts.grant === 'manage',
    canManage: superAdmin || opts.grant === 'manage',
    canManageAccess: superAdmin,
    level: superAdmin ? 'super_admin' : opts.grant || (opts.isLeader ? 'leader' : null),
  };
}

export async function loadRsvpGrant(
  supabaseAdmin: any,
  eventId: string | null | undefined,
  userId: string | null | undefined
): Promise<RsvpAccessLevel | null> {
  const eid = String(eventId || '').trim();
  const uid = String(userId || '').trim();
  if (!eid || !uid) return null;
  try {
    const { data, error } = await supabaseAdmin
      .from('event_rsvp_access')
      .select('level')
      .eq('event_id', eid)
      .eq('user_id', uid)
      .maybeSingle();
    if (error || !data) return null;
    return isRsvpAccessLevel(data.level) ? data.level : null;
  } catch {
    return null;
  }
}

/** Event ids this person was given access to (for the event picker). */
export async function listGrantedRsvpEventIds(supabaseAdmin: any, userId: string | null | undefined): Promise<string[]> {
  const uid = String(userId || '').trim();
  if (!uid) return [];
  try {
    const { data, error } = await supabaseAdmin.from('event_rsvp_access').select('event_id').eq('user_id', uid);
    if (error || !data) return [];
    return data.map((r: any) => String(r.event_id)).filter(Boolean);
  } catch {
    return [];
  }
}

/** The grant that covers one signup (looks up its event). */
export async function loadRsvpGrantForRegistration(
  supabaseAdmin: any,
  registrationId: string | null | undefined,
  userId: string | null | undefined
): Promise<RsvpAccessLevel | null> {
  const rid = String(registrationId || '').trim();
  if (!rid || !userId) return null;
  const { data } = await supabaseAdmin.from('event_registrations').select('event_id').eq('id', rid).maybeSingle();
  return data?.event_id ? loadRsvpGrant(supabaseAdmin, String(data.event_id), userId) : null;
}
