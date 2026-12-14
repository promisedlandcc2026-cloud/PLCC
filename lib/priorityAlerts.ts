export const URGENT_ANNOUNCEMENT_LINK = '/communication/announcements?urgent=1';

export function canSendUrgentAnnouncement(role: string | null | undefined): boolean {
  return ['SUPER_ADMIN', 'PASTOR', 'APOSTLE'].includes(String(role || '').trim().toUpperCase());
}

export function startedCallPath(link: string | null | undefined): string | null {
  const match = /^\/community\/chat\?channel=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(link || '');
  return match ? `/community/chat/${match[1]}?huddle=join` : null;
}
