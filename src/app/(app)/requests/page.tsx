import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Inbox, MessageSquare } from "lucide-react";
import { declineRequestAction } from "@/actions/stays";
import { EmptyState } from "@/components/galmee/empty-state";
import { ShareTextButton } from "@/components/galmee/share-text-button";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { daysBetween, formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatClock } from "@/lib/clock";
import { offers } from "@/lib/free-rooms";
import { formatBirr } from "@/lib/money";
import { answerFor, type RequestAnswer } from "@/lib/request-answer";
import { addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { listOpenDeposits } from "@/server/dal/deposits";
import { listBoardStays, listNewRequests, listOfferRooms, listRatePlans } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

export default async function RequestsPage() {
  const [requests, deposits, t, tDeposit, locale] = await Promise.all([
    listNewRequests(),
    listOpenDeposits(),
    getTranslations("requests"),
    getTranslations("deposit"),
    getLocale() as Promise<Locale>,
  ]);
  const { tenant } = await getSession();
  const answers = await answersTo(requests);
  const day = (d: string) => formatEthiopianDate(d, locale, { withEra: false });
  /** The answer as a text for the guest, in the language of the screen. */
  function reply(r: (typeof requests)[number], a: RequestAnswer | undefined): string | null {
    if (!a || a.kind === "passed") return null;
    const when = `${day(r.checkIn)} – ${day(r.checkOut)}`;
    if (a.kind === "none") return t("replyNo", { name: r.guestName, hotel: tenant.name, when });
    const price = a.offer.total === null ? "" : ` ${t("replyPrice", { total: formatBirr(a.offer.total, locale) })}`;
    return `${t("replyYes", { name: r.guestName, hotel: tenant.name, when, type: a.offer.typeName })}${price} ${t("replyAsk")}`;
  }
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
              <Answer answer={answers.get(r.id)} />
              {(() => {
                const text = reply(r, answers.get(r.id));
                return text ? (
                  <div className="flex flex-wrap items-center gap-x-5">
                    <a href={`sms:${r.phone}?body=${encodeURIComponent(text)}`} className="inline-flex min-h-12 items-center gap-1.5 text-sm underline underline-offset-4">
                      <MessageSquare className="size-4" aria-hidden />
                      {t("answerSms")}
                    </a>
                    <ShareTextButton lang={locale} label={t("answerShare")} text={text} />
                  </div>
                ) : null;
              })()}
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

/** For every request the room the hotel can offer on those days, from one read of the stays around them all. */
async function answersTo(requests: Awaited<ReturnType<typeof listNewRequests>>): Promise<Map<string, RequestAnswer>> {
  if (requests.length === 0) return new Map();
  const today = addisToday();
  const from = requests.reduce((d, r) => (r.checkIn < d ? r.checkIn : d), requests[0].checkIn);
  const to = requests.reduce((d, r) => (r.checkOut > d ? r.checkOut : d), requests[0].checkOut);
  const [{ types, rooms }, rates, stays] = await Promise.all([listOfferRooms(), listRatePlans(), listBoardStays(from, daysBetween(to, from), today)]);
  return new Map(requests.map((r) => [r.id, answerFor(r, offers(types, rooms, stays, rates, r.checkIn, r.checkOut), today)]));
}

async function Answer({ answer }: { answer: RequestAnswer | undefined }) {
  const t = await getTranslations("requests");
  const locale = (await getLocale()) as Locale;
  if (!answer) return null;
  const free = answer.kind === "asked" || answer.kind === "other";
  return (
    <p className={cn("text-sm font-semibold", free ? "text-money-in" : "text-urgent")}>
      {free
        ? `${t(answer.kind === "asked" ? "free" : "freeOther", { type: answer.offer.typeName, count: answer.offer.free.length })}${answer.offer.total === null ? "" : ` · ${formatBirr(answer.offer.total, locale)}`}`
        : t(answer.kind === "passed" ? "passed" : "none")}
    </p>
  );
}
