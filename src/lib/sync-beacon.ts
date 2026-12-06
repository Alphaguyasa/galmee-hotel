import type { BeaconReport } from "@/lib/galmee/offline-sync";

/** A phone that has nothing new to say still reports this often, so the owner's view knows it is alive. */
export const BEACON_HEARTBEAT_MS = 15 * 60 * 1000;

/** Waiting payments older than this make the owner's notice urgent: someone should open that phone. */
export const STALE_PENDING_MS = 6 * 60 * 60 * 1000;

export type SentBeacon = { pending: number; dead: number; at: number };

/**
 * The sync engine reports after every replay cycle (every minute while the app is open).
 * Only send when this phone's counts changed, or as a heartbeat every 15 minutes.
 */
export function shouldSendBeacon(last: SentBeacon | null, next: Pick<BeaconReport, "pending" | "dead">, now: number): boolean {
  if (!last) return true;
  if (last.pending !== next.pending || last.dead !== next.dead) return true;
  return now - last.at >= BEACON_HEARTBEAT_MS;
}

export type PendingSyncRow = {
  pending_sync: number | null;
  dead_sync: number | null;
  devices: number | null;
  oldest_pending_at: string | null;
};

export type PendingSyncDTO = {
  pending: number;
  refused: number;
  phones: number;
  /** Whole hours the oldest waiting entry has been on a phone; null when nothing waits. */
  oldestHours: number | null;
  urgent: boolean;
};

/** The owner/manager notice on the home screen; null when every phone is clear. */
export function pendingSyncNotice(row: PendingSyncRow | null, now: number): PendingSyncDTO | null {
  if (!row) return null;
  const pending = Math.max(0, row.pending_sync ?? 0);
  const refused = Math.max(0, row.dead_sync ?? 0);
  if (pending + refused === 0) return null;
  const oldest = row.oldest_pending_at ? Date.parse(row.oldest_pending_at) : NaN;
  const ageMs = pending > 0 && Number.isFinite(oldest) ? Math.max(0, now - oldest) : null;
  return {
    pending,
    refused,
    phones: Math.max(1, row.devices ?? 1),
    oldestHours: ageMs === null ? null : Math.floor(ageMs / 3_600_000),
    urgent: refused > 0 || (ageMs !== null && ageMs >= STALE_PENDING_MS),
  };
}
