import Link from "next/link";
import { IdPhotoView } from "@/components/hotel/id-photo-view";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { maskIdNumber } from "@/lib/guest-register";
import { formatBirr } from "@/lib/money";
import { getGuest } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { uuidParam } from "@/server/validation";

export default async function GuestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidParam.safeParse(id).success) notFound();
  const [guest, { profile }, t, tStay, locale] = await Promise.all([
    getGuest(id),
    getSession(),
    getTranslations("guests"),
    getTranslations("stay"),
    getLocale() as Promise<Locale>,
  ]);
  if (!guest) notFound();
  // Reception sees ID numbers in full only on the stay's check-in and the printed register.
  const showId = (n: string) => (profile.role === "staff" ? maskIdNumber(n) : n);
  const canSeePhotos = profile.role === "owner" || profile.role === "manager";
  return (
    <div className="grid max-w-xl gap-4">
      <header className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{guest.name}</h1>
        {guest.phone ? (
          <a href={`tel:${guest.phone}`} className="num w-fit text-primary underline underline-offset-4">
            {guest.phone}
          </a>
        ) : null}
        {guest.balance > 0 ? (
          <p className="num font-semibold text-destructive">{t("owes", { amount: formatBirr(guest.balance, locale) })}</p>
        ) : null}
      </header>
      <h2 className="text-lg font-semibold">{t("stays")}</h2>
      {guest.stays.length === 0 ? (
        <p className="text-muted-foreground">{t("noStays")}</p>
      ) : (
        <ul className="divide-y rounded-md border bg-card">
          {guest.stays.map((s) => (
            <li key={s.id}>
              <Link href={`/stays/${s.id}`} className="grid gap-0.5 p-3 hover:bg-accent">
                <span className="font-medium">{tStay("roomLine", { number: s.roomNumber, type: tStay(`statuses.${s.status}`) })}</span>
                <span className="num text-sm text-muted-foreground">
                  {formatEthiopianDate(s.checkIn, locale)} → {formatEthiopianDate(s.checkOut, locale)}
                </span>
                {s.idNumber ? (
                  <span className="num text-sm text-muted-foreground">
                    {tStay(`idTypes.${s.idType ?? "other"}`)}: {showId(s.idNumber)}
                  </span>
                ) : null}
              </Link>
              {canSeePhotos && s.hasIdPhoto ? (
                <div className="px-3 pb-3">
                  <IdPhotoView stay={s.id} guestName={guest.name} compact />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
