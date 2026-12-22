"use client";

import { createOfflineQueue, type OfflineQueue } from "@/lib/galmee/offline-queue";
import { createSyncEngine, type BeaconReport, type RpcCall, type SyncEngine } from "@/lib/galmee/offline-sync";
import { createClient } from "@/lib/supabase/client";
import { QUEUEABLE_RPCS } from "@/lib/offline-money";
import { shouldSendBeacon, type SentBeacon } from "@/lib/sync-beacon";

let instance: { queue: OfflineQueue; engine: SyncEngine } | null = null;

/** One queue and one replay engine per browser tab. */
export function getOffline(): { queue: OfflineQueue; engine: SyncEngine } {
  if (instance) return instance;
  const supabase = createClient();
  const call: RpcCall = async (rpc, args) => {
    // The list in offline-money.ts is the only way in; the queue refuses any other name.
    const { data, error, status } = await supabase.rpc(rpc as (typeof QUEUEABLE_RPCS)[number], args as never);
    return { data, error, status };
  };
  const queue = createOfflineQueue({ dbName: "galmee-hotel-queue", rpcs: QUEUEABLE_RPCS });
  // Tells owners and managers how many payments and charges are still waiting on this phone.
  let lastSent: SentBeacon | null = null;
  const beacon = async (b: BeaconReport) => {
    const now = Date.now();
    if (!shouldSendBeacon(lastSent, b, now)) return;
    const { error } = await supabase.rpc("ht_sync_beacon", {
      p_device: b.device,
      p_pending: b.pending,
      p_dead: b.dead,
      p_oldest_at: b.oldestAt ?? undefined,
    });
    if (!error) lastSent = { pending: b.pending, dead: b.dead, at: now };
  };
  instance = { queue, engine: createSyncEngine({ queue, call, beacon }) };
  return instance;
}
