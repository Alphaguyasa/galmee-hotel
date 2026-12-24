import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, Clock, LogIn, LogOut, MessageSquareText, Phone, Wallet } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { PrintButton } from "@/components/hotel/print-button";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { cashDayStrings } from "@/lib/galmee/cash-day";
import { formatBirr } from "@/lib/money";
import { addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { getDeskLists, type DeskStayDTO } from "@/server/dal/desk";
import { getSession } from "@/server/dal/session";
import { listWaiting } from "@/server/dal/waitlist";

/** Reception's list for today: who leaves and what they owe, who arrives, who comes tomorrow. */
export default async function DeskPage() {
  const today = addisToday();
  const [{ profile, tenant }, lists, waiting, t, tm, tWaiting, locale] = await Promise.all([getSession(), getDeskLists(today), listWaiting(today), getTranslations("desk"), getTranslations("guestMessages"), getTranslations("waiting"), getLocale() as Promise<Locale>]);
  const birr = (n: number) => formatBirr(n, locale);

  const row = (s: DeskStayDTO & { late?: number }, kind: "leaving" | "arriving") => (
    <li key={s.id} className="flex items-stretch break-inside-avoid">
      <Link href={`/stays/${s.id}`} prefetch={false} className="flex min-h-16 min-w-0 flex-1 items-start gap-3 p-3 hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
        <span className="num grid h-10 min-w-12 shrink-0 place-items-center rounded-md border-2 border-primary px-1 font-bold text-primary">
          <span className="sr-only">{t("room")} </span>
          {s.room}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-semibold break-words">{s.guest}</span>
          <span className="text-sm text-muted-foreground">
            {t("people", { count: s.people })}
            {s.phone ? <span className="num hidden print:inline"> · {s.phone}</span> : null}
            {kind === "arriving" ? ` · ${t("untilDay", { day: formatEthiopianDate(s.checkOut, locale, { withEra: false }) })}` : null}
          </span>
          {kind === "leaving" && s.balance !== null ? (
            <span className={cn("num text-sm font-semibold", s.balance > 0 ? "text-owed" : "text-money-in")}>
              {s.balance > 0 ? t("owes", { amount: birr(s.balance) }) : t("allPaid")}
            </span>
          ) : null}
          {s.late ? <span className="text-sm font-semibold text-destructive">{t(kind === "leaving" ? "overdue" : "notCome", { days: s.late })}</span> : null}
          {kind === "arriving" && s.dirty ? <span className="text-sm font-semibold text-warn">{t("roomDirty")}</span> : null}
          {s.depositPaid ? <span className="text-sm text-money-in">{t("depositPaid", { amount: birr(s.depositPaid) })}</span> : null}
        </span>
      </Link>
      {s.phone ? (
        <a href={`tel:${s.phone}`} className="print:hidden grid w-14 shrink-0 place-items-center border-l text-primary hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring" aria-label={t("call", { name: s.guest })}>
          <Phone className="size-5" aria-hidden />
        </a>
      ) : null}
    </li>
  );
  const sheet = "divide-y rounded-md border bg-card";

  return (
    <div className="grid max-w-xl gap-6 print:max-w-none print:p-8">
      <div className="grid gap-1">
        <Link href="/" className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary print:hidden">
          <ChevronLeft className="size-4" aria-hidden />
          {t("back")}
        </Link>
        <p className="hidden font-bold print:block">{tenant.name}</p>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="num text-sm text-muted-foreground">{formatEthiopianDate(today, locale)}</p>
        <Link href="/desk/cash" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "mt-2 w-fit bg-card print:hidden")}>
          <Wallet aria-hidden />
          {profile.role === "staff" ? cashDayStrings(locale).linkMine : cashDayStrings(locale).link}
        </Link>
        <Link href="/messages" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "mt-2 h-auto min-h-11 w-fit bg-card whitespace-normal print:hidden")}>
          <MessageSquareText aria-hidden />
          {tm("link")}
        </Link>
        {waiting?.length ? (
          <Link href="/waiting" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "mt-2 h-auto min-h-11 w-fit bg-card whitespace-normal print:hidden")}>
            <Clock aria-hidden />
            {tWaiting("desk", { count: waiting.length, free: waiting.filter((w) => w.free.length > 0).length })}
          </Link>
        ) : null}
      </div>

      <section className="grid gap-2" aria-labelledby="leaving">
        <h2 id="leaving" className="text-lg font-semibold">{t("leaving", { count: lists.leaving.length })}</h2>
        {lists.leaving.length === 0 ? <EmptyState icon={LogOut} message={t("noLeaving")} /> : <ul className={sheet}>{lists.leaving.map((s) => row(s, "leaving"))}</ul>}
      </section>
      <section className="grid gap-2" aria-labelledby="arriving">
        <h2 id="arriving" className="text-lg font-semibold">{t("arriving", { count: lists.arriving.length })}</h2>
        {lists.arriving.length === 0 ? <EmptyState icon={LogIn} message={t("noArriving")} /> : <ul className={sheet}>{lists.arriving.map((s) => row(s, "arriving"))}</ul>}
      </section>
      {lists.tomorrow.length > 0 ? (
        <section className="grid gap-2" aria-labelledby="tomorrow">
          <h2 id="tomorrow" className="text-lg font-semibold">{t("tomorrow", { count: lists.tomorrow.length })}</h2>
          <ul className={sheet}>{lists.tomorrow.map((s) => row({ ...s, dirty: false }, "arriving"))}</ul>
        </section>
      ) : null}
      <PrintButton label={t("print")} />
    </div>
  );
}
