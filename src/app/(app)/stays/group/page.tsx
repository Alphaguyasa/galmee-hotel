import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, BedDouble } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { GroupForm } from "@/components/hotel/group-form";
import type { Locale } from "@/i18n/config";
import { daysBetween, formatEthiopianDate } from "@/lib/ethiopian-date";
import { askedDays, offers } from "@/lib/free-rooms";
import { addDays, addisToday } from "@/lib/room-board";
import { listBoardStays, listOfferRooms, listRatePlans } from "@/server/dal/hotel";

/** One booking for many rooms: a wedding, a bus, a workshop. The days come from the free-rooms page. */
export default async function GroupBookingPage({ searchParams }: { searchParams: Promise<{ checkIn?: string; checkOut?: string }> }) {
  const params = await searchParams;
  const today = addisToday();
  const { checkIn, checkOut } = askedDays(params.checkIn, params.checkOut, today, addDays);
  const nights = daysBetween(checkOut, checkIn);
  const [{ types, rooms }, stays, rates, t, tFree, locale] = await Promise.all([
    listOfferRooms(),
    listBoardStays(checkIn, nights, today),
    listRatePlans(),
    getTranslations("group"),
    getTranslations("freeRooms"),
    getLocale() as Promise<Locale>,
  ]);
  const free = offers(types, rooms, stays, rates, checkIn, checkOut).filter((o) => o.free.length > 0);
  const day = (d: string) => formatEthiopianDate(d, locale, { withEra: false });

  return (
    <div className="grid max-w-xl grid-cols-1 gap-5">
      <Link href={`/rooms/free?checkIn=${checkIn}&checkOut=${checkOut}`} className="flex min-h-12 items-center gap-2 justify-self-start text-sm text-primary">
        <ArrowLeft className="size-4 shrink-0" aria-hidden />
        {t("back")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="font-semibold">
          {day(checkIn)} – {day(checkOut)} <span className="num font-normal text-muted-foreground">· {tFree("nights", { count: nights })}</span>
        </p>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>
      {free.length === 0 ? <EmptyState icon={BedDouble} message={tFree("full")} /> : <GroupForm offers={free} checkIn={checkIn} checkOut={checkOut} />}
    </div>
  );
}
