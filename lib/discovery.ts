/** Ministry Discovery page — client helpers (Dec 12 2026). Rules: api/_utils/departments/discovery.ts */
import type { DiscoveryConfig } from '../api/_utils/departments/discovery';

export * from '../api/_utils/departments/discovery';

export type DiscoveryPayload = {
  ready: boolean;
  isDefault: boolean;
  canCustomize: boolean;
  config: DiscoveryConfig;
  version: number;
  leaders: { userId: string; name: string; deptRole: string; title: string | null; avatarUrl: string | null }[];
  draft?: { config: DiscoveryConfig; version: number; updatedAt: string | null; updatedByName: string | null } | null;
  draftVersion?: number;
};

/** Public address of a department picture (banner or gallery photo). */
export function departmentImageUrl(path: string): string | null {
  const base = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  return base ? `${base}/storage/v1/object/public/department-banners/${path}` : null;
}
