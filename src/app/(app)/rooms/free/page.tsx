import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, BedDouble, Clock, FileText } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { ShareTextButton } from "@/components/galmee/share-text-button";
import { DateField } from "@/components/hotel/fields";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { daysBetween, formatEthiopianDate } from "@/lib/ethiopian-date";
import { askedDays, offers } from "@/lib/free-rooms";
import { proformaStrings } from "@/lib/galmee/proforma";
import { formatBirr } from "@/lib/money";
import { addDays, addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { listBoardStays, listOfferRooms, listRatePlans } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { hasWaitlist } from "@/server/dal/waitlist";

/** The question on the phone: which rooms are free from one day to another, and for how much. */
export default async function FreeRoomsPage({ searchParams }: { searchParams: Promise<{ checkIn?: string; checkOut?: string }> }) {
  const params = await searchParams;
  const today = addisToday();
  const { checkIn, checkOut } = askedDays(params.checkIn, params.checkOut, today, addDays);
  const nights = daysBetween(checkOut, checkIn);
  const [{ tenant }, { types, rooms }, stays, rates, canWait, t, tWaiting, locale] = await Promise.all([
    getSession(),
    listOfferRooms(),
    listBoardStays(checkIn, nights, today),
    listRatePlans(),
    hasWaitlist(),
    getTranslations("freeRooms"),
    getTranslations("waiting"),
    getLocale() as Promise<Locale>,
  ]);
  const list = offers(types, rooms, stays, rates, checkIn, checkOut);
  const day = (d: string) => formatEthiopianDate(d, locale, { withEra: false });
  const money = (n: number) => formatBirr(n, locale);
  const free = list.filter((o) => o.free.length > 0);
  const quote = [
    tenant.name,
    `${day(checkIn)} – ${day(checkOut)} (${t("nights", { count: nights })})`,
    ...free.map((o) => (o.total === null ? `${o.typeName}: ${t("askPrice")}` : `${o.typeName} (${t("people", { count: o.capacity })}): ${t("quoteLine", { nightly: money(o.nightly!), total: money(o.total) })}`)),
    t("quoteNote"),
  ].join("\n");

  return (
    <div className="grid max-w-xl grid-cols-1 gap-5">
      <Link href="/" className="flex h-12 items-center gap-2 justify-self-start text-sm text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>
      <form method="get" action="/rooms/free" className="grid gap-3 rounded-md border bg-card p-3">
        <div key={`${checkIn}${checkOut}`} className="grid gap-3 sm:grid-cols-2">
          <DateField name="checkIn" label={t("from")} defaultValue={checkIn} min={today} />
          <DateField name="checkOut" label={t("to")} defaultValue={checkOut} min={today} />
        </div>
        <Button type="submit" size="lg">
          {t("look")}
        </Button>
      </form>
      <h2 className="text-lg font-semibold">
        {day(checkIn)} – {day(checkOut)} <span className="num font-normal text-muted-foreground">· {t("nights", { count: nights })}</span>
      </h2>
      {list.length === 0 ? (
        <EmptyState icon={BedDouble} message={t("noRooms")} />
      ) : (
        <ul className="grid gap-3">
          {list.map((o) => (
            <li key={o.typeId} className={cn("grid gap-3 rounded-md border bg-card p-3", o.free.length === 0 && "bg-transparent")}>
              <div className="flex items-start justify-between gap-3">
                <div className="grid min-w-0 gap-0.5">
                  <h3 className="font-bold break-words">{o.typeName}</h3>
                  <p className="text-sm text-muted-foreground">{t("people", { count: o.capacity })}</p>
                  <p className={cn("text-sm font-semibold", o.free.length > 0 ? "text-money-in" : "text-urgent")}>{o.free.length > 0 ? t("free", { free: o.free.length, all: o.inService }) : t("full")}</p>
                  {o.free.length === 0 && o.nightsPossible > 0 ? <p className="text-sm">{t("shorter", { count: o.nightsPossible })}</p> : null}
                </div>
                <div className="grid shrink-0 justify-items-end gap-0.5">
                  {o.total === null ? (
                    <p className="text-sm text-muted-foreground">{t("noPrice")}</p>
                  ) : (
                    <>
                      <p className="num text-lg font-bold">{money(o.total)}</p>
                      <p className="num text-sm text-muted-foreground">{t("perNight", { rate: money(o.nightly!) })}</p>
                      {o.season ? <p className="text-sm text-muted-foreground">{o.season}</p> : null}
                    </>
                  )}
                </div>
              </div>
              {o.free.length > 0 ? (
                <ul aria-label={t("book", { type: o.typeName })} className="flex flex-wrap gap-2">
                  {o.free.map((r) => (
                    <li key={r.id}>
                      <Link href={`/stays/new?room=${r.id}&in=${checkIn}&out=${checkOut}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "num min-h-12 min-w-14")}>
                        <span className="sr-only">{t("bookRoom")} </span>
                        {r.number}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {free.reduce((n, o) => n + o.free.length, 0) > 1 ? (
        <Link href={`/stays/group?checkIn=${checkIn}&checkOut=${checkOut}`} prefetch={false} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-auto min-h-12 bg-card whitespace-normal")}>
          {t("several")}
        </Link>
      ) : null}
      {canWait ? (
        <Link href={`/waiting?checkIn=${checkIn}&checkOut=${checkOut}`} prefetch={false} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-auto min-h-12 bg-card whitespace-normal")}>
          <Clock aria-hidden />
          {tWaiting("link")}
        </Link>
      ) : null}
      <Link href={`/proforma?checkIn=${checkIn}&checkOut=${checkOut}`} prefetch={false} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-auto min-h-12 bg-card whitespace-normal")}>
        <FileText aria-hidden />
        {proformaStrings(locale).title}
      </Link>
      {free.length > 0 ? (
        <div className="grid gap-1">
          <ShareTextButton lang={locale} label={t("share")} text={quote} />
          <p className="text-sm text-muted-foreground">{t("shareHint")}</p>
        </div>
      ) : null}
    </div>
  );
}
