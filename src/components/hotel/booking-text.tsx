import { getLocale, getTranslations } from "next-intl/server";
import { SendText } from "@/components/galmee/send-text";
import type { Locale } from "@/i18n/config";
import { formatClock } from "@/lib/clock";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";
import type { DepositDTO, DepositSettingsDTO } from "@/server/dal/deposits";
import type { SiteSettingsDTO } from "@/server/dal/hotel";

/** The booking as a text for the guest: days, room, price, how to pay the deposit, where the hotel is. The phone sends it, not the app. */
export async function BookingText({
  hotel,
  site,
  stay,
  otherRooms,
  deposit,
  settings,
}: {
  hotel: string;
  site: Pick<SiteSettingsDTO, "address" | "phone"> | null;
  stay: { guestName: string; guestPhone: string | null; checkIn: string; checkOut: string; roomTypeName: string; nights: number; roomTotal: number };
  otherRooms: number;
  deposit: DepositDTO | null;
  settings: DepositSettingsDTO | null;
}) {
  const [t, locale] = await Promise.all([getTranslations("bookingText"), getLocale() as Promise<Locale>]);
  const day = (d: string) => formatEthiopianDate(d, locale, { withEra: false });
  const text = [
    t("hello", { name: stay.guestName, hotel }),
    t("days", { from: day(stay.checkIn), to: day(stay.checkOut), nights: stay.nights }),
    t("room", { type: stay.roomTypeName, total: formatBirr(stay.roomTotal, locale) }),
    otherRooms > 0 ? t("others", { count: otherRooms }) : null,
    deposit?.status === "requested" && settings?.telebirrNumber
      ? t("deposit", { amount: formatBirr(deposit.amount, locale), number: settings.telebirrNumber, code: deposit.code, when: `${day(deposit.expiresAt)} ${formatClock(deposit.expiresAt)}` })
      : null,
    deposit?.status === "paid" ? t("depositPaid", { amount: formatBirr(deposit.amount, locale) }) : null,
    [site?.address, site?.phone].filter(Boolean).join(" · ") || null,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return (
    <section className="grid gap-1 rounded-md border bg-card p-4" aria-labelledby="booking-text">
      <h2 id="booking-text" className="font-semibold">
        {t("title")}
      </h2>
      <p className="text-sm break-words whitespace-pre-line text-muted-foreground">{text}</p>
      <SendText phone={stay.guestPhone} text={text} lang={locale} />
    </section>
  );
}
