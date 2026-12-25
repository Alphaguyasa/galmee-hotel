import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { ArriveTogetherForm } from "@/components/hotel/arrive-together-form";
import { RegisterFields } from "@/components/hotel/register-fields";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { addisToday } from "@/lib/room-board";
import { roomsArriving } from "@/lib/rooms-together";
import { getRegisterSuggestions, getStay, guestsStillIn, listSiblingStays } from "@/server/dal/hotel";
import { uuidParam } from "@/server/validation";

/** A group at the desk: all its rooms that start today are checked in from one sheet. */
export default async function ArriveTogetherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidParam.safeParse(id).success) notFound();
  const stay = await getStay(id);
  if (!stay) notFound();
  const siblings = await listSiblingStays(stay);
  const starting = roomsArriving([{ id: stay.id, roomNumber: stay.roomNumber, checkIn: stay.checkIn, checkOut: stay.checkOut, status: stay.status, balance: 0 }, ...siblings], addisToday());
  // A room the last guest has not left takes nobody; it is named instead.
  const roomOf = new Map([[stay.id, stay.roomId], ...siblings.map((s) => [s.id, s.roomId] as const)]);
  const stillIn = await guestsStillIn(starting.flatMap((r) => roomOf.get(r.id) ?? []));
  const lastGuest = (r: { id: string }) => stillIn.get(roomOf.get(r.id) ?? "");
  const rooms = starting.filter((r) => !lastGuest(r));
  const blocked = starting.filter(lastGuest);
  // Everybody is in already: the stay page says so better than an empty sheet.
  if (rooms.length === 0) redirect(`/stays/${id}`);
  const [suggestions, t, tStay, locale] = await Promise.all([getRegisterSuggestions(), getTranslations("together"), getTranslations("stay"), getLocale() as Promise<Locale>]);
  return (
    <div className="grid max-w-xl grid-cols-1 gap-4">
      <Link href={`/stays/${id}`} className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary">
        <ChevronLeft className="size-4 shrink-0" aria-hidden />
        <span className="break-words">{stay.guestName}</span>
      </Link>
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">{t("arriveTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("arriveIntro", { name: stay.guestName })}</p>
      </div>
      {blocked.map((r) => {
        const last = lastGuest(r)!;
        return (
          <p key={r.id} className="rounded-md border border-warn/40 bg-warn/10 p-3 text-sm font-semibold">
            <Link href={`/stays/${last.stay}`} prefetch={false} className="underline underline-offset-4">
              {tStay("stillIn", { guest: last.guest, room: r.roomNumber, date: formatEthiopianDate(last.checkOut, locale, { withEra: false }) })}
            </Link>
          </p>
        );
      })}
      <ArriveTogetherForm stay={id} rooms={rooms.map((r) => ({ id: r.id, roomNumber: r.roomNumber }))}>
        <RegisterFields nationality={stay.nationality} suggestions={suggestions} />
      </ArriveTogetherForm>
    </div>
  );
}
