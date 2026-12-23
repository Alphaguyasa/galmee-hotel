import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { ProformaMaker } from "@/components/galmee/proforma-maker";
import type { Locale } from "@/i18n/config";
import { daysBetween, formatEthiopianDate } from "@/lib/ethiopian-date";
import { askedDays, offers } from "@/lib/free-rooms";
import { isoToEth } from "@/lib/galmee/eth-calendar";
import { newProforma, proformaNumber, proformaStrings } from "@/lib/galmee/proforma";
import { addDays, addisToday } from "@/lib/room-board";
import { listBoardStays, listOfferRooms, listRatePlans, getSiteSettings, listUsualCharges } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

/** A proforma for an office or an NGO: from the days asked for on "Free rooms", or empty. */
export default async function ProformaPage({ searchParams }: { searchParams: Promise<{ checkIn?: string; checkOut?: string }> }) {
  const params = await searchParams;
  const today = addisToday();
  const { checkIn, checkOut } = askedDays(params.checkIn, params.checkOut, today, addDays);
  const nights = daysBetween(checkOut, checkIn);
  const [{ tenant, userId }, { types, rooms }, stays, rates, site, usual, t, locale] = await Promise.all([
    getSession(),
    listOfferRooms(),
    listBoardStays(checkIn, nights, today),
    listRatePlans(),
    getSiteSettings().catch(() => null),
    listUsualCharges(),
    getTranslations("freeRooms"),
    getLocale() as Promise<Locale>,
  ]);
  const asked = params.checkIn !== undefined;
  const list = offers(types, rooms, stays, rates, checkIn, checkOut).filter((o) => o.nightly !== null);
  const day = (d: string) => formatEthiopianDate(d, locale, { withEra: false });
  const s = proformaStrings(locale);
  const start = newProforma({
    source: asked ? `rooms:${checkIn}:${checkOut}` : "",
    number: proformaNumber(isoToEth(today), 1),
    lang: locale,
    about: asked ? `${day(checkIn)} – ${day(checkOut)}` : "",
    lines: asked ? list.filter((o) => o.free.length > 0).map((o) => ({ name: `${o.typeName}, ${t("nights", { count: nights })}`, qty: "1", price: String(o.total) })) : undefined,
  });

  return (
    <div className="grid max-w-2xl grid-cols-1 gap-5 print:max-w-none">
      <div className="grid gap-1 print:hidden">
        <Link href="/rooms/free" className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary">
          <ChevronLeft className="size-4" aria-hidden />
          {t("title")}
        </Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{s.title}</h1>
        <p className="text-muted-foreground">{s.intro}</p>
      </div>
      <ProformaMaker
        lang={locale}
        scope={`hotel:${tenant.id}:${userId}`}
        today={today}
        business={{ name: tenant.name, logoUrl: tenant.logoUrl, contact: [site?.address, site?.phone].filter(Boolean).join(" · ") || null }}
        start={start}
        prices={[...list.map((o) => ({ name: o.typeName, price: o.nightly! })), ...usual.flatMap((u) => (u.description ? [{ name: u.description, price: u.amount }] : []))]}
      />
    </div>
  );
}
