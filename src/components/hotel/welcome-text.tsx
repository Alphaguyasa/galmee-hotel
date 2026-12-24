import { getLocale, getTranslations } from "next-intl/server";
import { GuestText } from "@/components/hotel/guest-text";
import { type Locale } from "@/i18n/config";
import { guestDate } from "@/lib/guest-date";
import { houseIsEmpty, type House } from "@/lib/house";

/** For a guest who has just moved in: room, Wi-Fi, breakfast, when to leave. The phone sends it, not the app. */
export async function WelcomeText({ hotel, house, stay }: { hotel: string; house: House; stay: { guestName: string; guestPhone: string | null; roomNumber: string; checkOut: string } }) {
  if (houseIsEmpty(house)) return null;
  const [screen, tCommon, locale] = await Promise.all([getTranslations("house"), getTranslations("common"), getLocale() as Promise<Locale>]);
  const write = async (lang: Locale) => {
    const t = await getTranslations({ locale: lang, namespace: "house" });
    const day = guestDate(stay.checkOut, lang, { withEra: false });
    return [
      t("welcome", { name: stay.guestName, hotel, number: stay.roomNumber }),
      house.wifiName ? `Wi-Fi: ${house.wifiName}` : null,
      house.wifiPassword ? `${t("password")}: ${house.wifiPassword}` : null,
      house.breakfast ? `${t("breakfast")}: ${house.breakfast}` : null,
      house.leaveBy ? t("leaveOn", { date: day, time: house.leaveBy }) : null,
      house.notes,
    ]
      .filter((line) => line !== null)
      .join("\n");
  };
  const [am, om, en] = await Promise.all([write("am"), write("om"), write("en")]);
  return (
    <details className="rounded-md border bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{screen("sendTitle")}</summary>
      <div className="border-t p-4">
        <GuestText texts={{ am, om, en }} phone={stay.guestPhone} lang={locale} label={tCommon("language")} />
      </div>
    </details>
  );
}
