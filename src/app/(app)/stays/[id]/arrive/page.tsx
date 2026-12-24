import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { ArriveTogetherForm } from "@/components/hotel/arrive-together-form";
import { RegisterFields } from "@/components/hotel/register-fields";
import { addisToday } from "@/lib/room-board";
import { roomsArriving } from "@/lib/rooms-together";
import { getRegisterSuggestions, getStay, listSiblingStays } from "@/server/dal/hotel";
import { uuidParam } from "@/server/validation";

/** A group at the desk: all its rooms that start today are checked in from one sheet. */
export default async function ArriveTogetherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidParam.safeParse(id).success) notFound();
  const stay = await getStay(id);
  if (!stay) notFound();
  const siblings = await listSiblingStays(stay);
  const rooms = roomsArriving([{ id: stay.id, roomNumber: stay.roomNumber, checkIn: stay.checkIn, checkOut: stay.checkOut, status: stay.status, balance: 0 }, ...siblings], addisToday());
  // Everybody is in already: the stay page says so better than an empty sheet.
  if (rooms.length === 0) redirect(`/stays/${id}`);
  const [suggestions, t] = await Promise.all([getRegisterSuggestions(), getTranslations("together")]);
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
      <ArriveTogetherForm stay={id} rooms={rooms.map((r) => ({ id: r.id, roomNumber: r.roomNumber }))}>
        <RegisterFields nationality={stay.nationality} suggestions={suggestions} />
      </ArriveTogetherForm>
    </div>
  );
}
