"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { hotelErrorKey } from "@/lib/hotel-errors";
import { QueueClosedError } from "@/lib/galmee/offline-sync";
import { useBilling } from "@/lib/galmee/use-billing";
import { getOffline } from "@/lib/offline";
import { checkInRpcArgs } from "@/lib/offline-money";

type Note = { kind: "error"; key: string } | { kind: "queued" } | null;

/**
 * Check-in sheet on the stay page. With the network it checks the guest in at once; without it
 * the check-in waits on this phone with the register details (same client_ref, safe to send
 * twice) and the sync chip sends it when the network is back. The ID photo needs the network,
 * so offline it is added later from this page.
 */
export function CheckInForm({ submitLabel, children }: { submitLabel: string; children: React.ReactNode }) {
  const t = useTranslations("errors");
  const tStay = useTranslations("stay");
  const router = useRouter();
  const { locked } = useBilling();
  const [note, setNote] = useState<Note>(null);
  const [clientRef, setClientRef] = useState(() => crypto.randomUUID());
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const args = checkInRpcArgs({ ...Object.fromEntries(new FormData(e.currentTarget)), clientRef });
    if (!args) return setNote({ kind: "error", key: "form" });
    startTransition(async () => {
      try {
        const res = await getOffline().engine.callOrQueue("ht_set_guest_id", args);
        if (res.status === "rejected") return setNote({ kind: "error", key: hotelErrorKey(res.error.message) });
        if (res.status === "queued") {
          // Keep the details on screen; a new ref only if reception changes and sends again.
          setClientRef(crypto.randomUUID());
          return setNote({ kind: "queued" });
        }
        setNote(null);
        router.refresh();
      } catch (e) {
        setNote({ kind: "error", key: e instanceof QueueClosedError ? "locked" : "generic" });
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      {children}
      {locked || note?.kind === "error" ? (
        <p role="alert" className="text-sm text-destructive">
          {t(locked || note?.kind !== "error" ? "locked" : note.key)}
        </p>
      ) : null}
      {note?.kind === "queued" ? (
        <p role="status" className="rounded-md border border-dashed p-3 text-sm">
          {tStay("checkInQueued")}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending || locked || note?.kind === "queued"} aria-busy={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
