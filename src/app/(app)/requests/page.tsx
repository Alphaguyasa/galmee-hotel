import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Inbox } from "lucide-react";
import { declineRequestAction } from "@/actions/stays";
import { EmptyState } from "@/components/galmee/empty-state";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatClock } from "@/lib/clock";
import { formatBirr } from "@/lib/money";
import { listOpenDeposits } from "@/server/dal/deposits";
import { listNewRequests } from "@/server/dal/hotel";

export default async function RequestsPage() {
  const [requests, deposits, t, tDeposit, locale] = await Promise.all([
    listNewRequests(),
    listOpenDeposits(),
    getTranslations("requests"),
    getTranslations("deposit"),
    getLocale() as Promise<Locale>,
  ]);
  return (
    <div className="grid max-w-xl gap-4">
      <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
      {requests.length === 0 ? (
        <EmptyState icon={Inbox} message={t("empty")} />
      ) : (
        <ul className="grid gap-3">
          {requests.map((r) => (
            <li key={r.id} className="grid gap-2 rounded-md border bg-card p-3">
              <div>
                <div className="font-semibold">{r.guestName}</div>
                <a href={`tel:${r.phone}`} className="num text-sm text-primary underline underline-offset-4">
                  {r.phone}
                </a>
              </div>
              <p className="num text-sm">
                {formatEthiopianDate(r.checkIn, locale)} → {formatEthiopianDate(r.checkOut, locale)}
              </p>
              <p className="text-sm text-muted-foreground">
                {t("details", { type: r.roomTypeName ?? t("anyType"), adults: r.adults })}
              </p>
              {r.message ? <p className="text-sm">{r.message}</p> : null}
              <div className="grid grid-cols-2 gap-2">
                <Link href={`/stays/new?request=${r.id}`} prefetch={false} className={buttonVariants()}>
                  {t("confirm")}
                </Link>
                <form action={declineRequestAction.bind(null, r.id)} className="grid">
                  <Button type="submit" variant="outline">
                    {t("decline")}
                  </Button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
      {deposits.length > 0 ? (
        <section className="grid gap-2" aria-labelledby="deposits">
          <h2 id="deposits" className="text-lg font-semibold">{tDeposit("listTitle")}</h2>
          <p className="text-sm text-muted-foreground">{tDeposit("listHint")}</p>
          <ul className="divide-y rounded-md border bg-card">
            {deposits.map((d) => (
              <li key={d.id}>
                <Link href={`/stays/${d.stayId}`} prefetch={false} className="flex items-start justify-between gap-3 p-3 hover:bg-accent">
                  <span className="grid min-w-0 gap-0.5">
                    <span className="font-semibold break-words">{d.guest}</span>
                    <span className="num text-sm">{d.code}</span>
                    <span className="text-sm text-muted-foreground">
                      {tDeposit("until", { when: `${formatEthiopianDate(d.expiresAt, locale, { withEra: false })} ${formatClock(d.expiresAt)}` })}
                    </span>
                  </span>
                  <span className="num shrink-0 font-semibold">{formatBirr(d.amount, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
