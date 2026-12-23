import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { ReceiptQr } from "@/components/galmee/receipt-qr";
import { PrintButton } from "@/components/hotel/print-button";
import { houseIsEmpty, wifiCode } from "@/lib/house";
import { getHouse } from "@/server/dal/house";
import { getSession } from "@/server/dal/session";

/** A card to print and leave in every room: the Wi-Fi with a code the camera reads, breakfast, and when to leave. */
export default async function RoomCardPage() {
  const [house, { tenant }, t] = await Promise.all([getHouse(), getSession(), getTranslations("house")]);
  if (!house || houseIsEmpty(house)) notFound();
  const lines: [string, string][] = [];
  if (house.breakfast) lines.push([t("breakfast"), house.breakfast]);
  if (house.leaveBy) lines.push([t("leaveBy"), house.leaveBy]);

  return (
    <div className="grid max-w-md grid-cols-1 gap-4">
      <Link href="/settings#house" className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary print:hidden">
        <ChevronLeft className="size-4" aria-hidden />
        {t("title")}
      </Link>
      <article className="grid gap-5 rounded-md border bg-card p-6 text-center">
        <h1 className="text-2xl font-bold break-words">{tenant.name}</h1>
        {house.wifiName ? (
          <section className="grid gap-2" aria-label="Wi-Fi">
            <ReceiptQr value={wifiCode(house.wifiName, house.wifiPassword)} size={200} label={t("codeLabel", { name: house.wifiName })} />
            <p className="text-sm">{t("scan")}</p>
            <dl className="grid gap-1">
              <div>
                <dt className="text-sm text-muted-foreground">Wi-Fi</dt>
                <dd className="text-xl font-bold break-words">{house.wifiName}</dd>
              </div>
              {house.wifiPassword ? (
                <div>
                  <dt className="text-sm text-muted-foreground">{t("password")}</dt>
                  <dd className="num text-xl font-bold break-all">{house.wifiPassword}</dd>
                </div>
              ) : null}
            </dl>
          </section>
        ) : null}
        {lines.length > 0 ? (
          <dl className="grid gap-3 border-t pt-4">
            {lines.map(([name, value]) => (
              <div key={name}>
                <dt className="text-sm text-muted-foreground">{name}</dt>
                <dd className="font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {house.notes ? <p className="border-t pt-4 break-words whitespace-pre-line">{house.notes}</p> : null}
      </article>
      <PrintButton label={t("print")} />
    </div>
  );
}
