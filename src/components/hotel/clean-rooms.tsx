"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { QueueClosedError } from "@/lib/galmee/offline-sync";
import { useSyncState } from "@/lib/galmee/use-sync-state";
import { hotelErrorKey } from "@/lib/hotel-errors";
import { getOffline } from "@/lib/offline";
import { waitingClean } from "@/lib/offline-money";

/** One button per room to clean. Works without network: the room waits on this phone and leaves the list at once. */
export function CleanRooms({ rooms }: { rooms: { id: string; number: string }[] }) {
  const t = useTranslations("board");
  const tErr = useTranslations("errors");
  const router = useRouter();
  const [{ queue, engine }] = useState(getOffline);
  const syncState = useSyncState(engine);
  const [waiting, setWaiting] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    queue
      .list("pending")
      .then((entries) => live && setWaiting(waitingClean(entries)))
      .catch(() => {}); // no storage on this browser: nothing can be waiting
    return () => {
      live = false;
    };
  }, [queue, syncState]);

  const left = rooms.filter((r) => !waiting.has(r.id));
  const mark = (room: { id: string; number: string }) =>
    start(async () => {
      setError(null);
      try {
        const res = await engine.callOrQueue("ht_set_housekeeping", { p_room: room.id, p_state: "clean", p_label: room.number });
        if (res.status === "rejected") setError(tErr(hotelErrorKey(res.error.message)));
        else if (res.status === "ok") router.refresh();
      } catch (e) {
        setError(tErr(e instanceof QueueClosedError ? "locked" : "generic"));
      }
    });

  return (
    <section className="grid gap-2" aria-labelledby="cleaning">
      <h2 id="cleaning" className="font-semibold">
        {t("cleaningTitle")}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {left.map((room) => (
          <li key={room.id}>
            <Button type="button" variant="outline" className="bg-card" disabled={pending} onClick={() => mark(room)}>
              {t("markClean", { room: room.number })}
            </Button>
          </li>
        ))}
      </ul>
      {waiting.size > 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("cleanWaiting", { count: rooms.length - left.length })}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
