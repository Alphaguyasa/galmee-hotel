"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CloudOff } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { useSyncState } from "@/lib/galmee/use-sync-state";
import { formatBirr } from "@/lib/money";
import { getOffline } from "@/lib/offline";
import { waitingForStay, type StayWaiting } from "@/lib/offline-money";

/**
 * Payments, charges and a check-in for this stay that are still waiting on this phone for the
 * network, with the balance they will leave. Re-read whenever the queue changes; hidden when
 * nothing waits. Keeps reception from taking the same money twice after an offline reload.
 */
export function StayWaitingBox({ stayId, balance }: { stayId: string; balance: number }) {
  const t = useTranslations("sync");
  const locale = useLocale() as Locale;
  const [{ queue, engine }] = useState(getOffline);
  const state = useSyncState(engine);
  const [waiting, setWaiting] = useState<StayWaiting | null>(null);

  useEffect(() => {
    let live = true;
    void queue.list("pending").then((entries) => {
      if (live) setWaiting(waitingForStay(entries, stayId));
    });
    return () => {
      live = false;
    };
  }, [queue, stayId, state]);

  if (!waiting || waiting.lines.length === 0) return null;
  const birr = (n: number) => formatBirr(n, locale);
  const after = Math.round((balance - waiting.payments + waiting.charges) * 100) / 100;

  return (
    <section aria-labelledby="stay-waiting" role="status" className="grid gap-2 rounded-md border border-warning bg-card p-4">
      <h2 id="stay-waiting" className="flex items-center gap-2 font-semibold">
        <CloudOff className="size-5 shrink-0 text-warning" aria-hidden />
        {t("stayWaitingTitle")}
      </h2>
      <ul className="num grid gap-1 text-sm">
        {waiting.lines.map((l, i) => (
          <li key={i}>
            {l.kind === "payment"
              ? t("queuedPayment", { amount: birr(l.amount) })
              : l.kind === "charge"
                ? t("queuedCharge", { amount: birr(l.amount) })
                : t("stayWaitingCheckIn")}
          </li>
        ))}
      </ul>
      {waiting.payments > 0 || waiting.charges > 0 ? (
        <p className="num text-sm font-medium">{t("stayWaitingBalance", { amount: birr(after) })}</p>
      ) : null}
      <p className="text-sm text-muted-foreground">{t("stayWaitingHint")}</p>
    </section>
  );
}
