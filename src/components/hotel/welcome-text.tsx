import { getLocale, getTranslations } from "next-intl/server";
import { MessageSquare } from "lucide-react";
import { ShareTextButton } from "@/components/galmee/share-text-button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { houseIsEmpty, type House } from "@/lib/house";

/** For a guest who has just moved in: room, Wi-Fi, breakfast, when to leave. The phone sends it, not the app. */
export async function WelcomeText({ hotel, house, stay }: { hotel: string; house: House; stay: { guestName: string; guestPhone: string | null; roomNumber: string; checkOut: string } }) {
  if (houseIsEmpty(house)) return null;
  const [t, locale] = await Promise.all([getTranslations("house"), getLocale() as Promise<Locale>]);
  const day = formatEthiopianDate(stay.checkOut, locale, { withEra: false });
  const text = [
    t("welcome", { name: stay.guestName, hotel, number: stay.roomNumber }),
    house.wifiName ? `Wi-Fi: ${house.wifiName}` : null,
    house.wifiPassword ? `${t("password")}: ${house.wifiPassword}` : null,
    house.breakfast ? `${t("breakfast")}: ${house.breakfast}` : null,
    house.leaveBy ? t("leaveOn", { date: day, time: house.leaveBy }) : null,
    house.notes,
  ]
    .filter((line) => line !== null)
    .join("\n");
  return (
    <details className="rounded-md border bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{t("sendTitle")}</summary>
      <div className="grid gap-1 border-t p-4">
        <p className="text-sm break-words whitespace-pre-line text-muted-foreground">{text}</p>
        <div className="flex flex-wrap items-center gap-x-5">
          {stay.guestPhone ? (
            <a href={`sms:${stay.guestPhone}?body=${encodeURIComponent(text)}`} className="inline-flex min-h-12 items-center gap-1.5 text-sm underline underline-offset-4">
              <MessageSquare className="size-4" aria-hidden />
              {t("sms")}
            </a>
          ) : null}
          <ShareTextButton lang={locale} label={t("share")} text={text} />
        </div>
      </div>
    </details>
  );
}
