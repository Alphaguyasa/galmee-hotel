import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ReceiptPreview, type ReceiptLine } from "@/components/galmee/receipt-preview";
import { PaperSwitch, paperFromParam } from "@/components/hotel/paper-switch";
import { PrintButton } from "@/components/hotel/print-button";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { housekeepingSheet, roomsToFix } from "@/lib/housekeeping";
import { addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { listBoardStays, listRooms } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

/** Today's cleaning sheet for housekeeping, on the 58 or 80 mm roll: rooms only, no guest names. */
export default async function HousekeepingPage({ searchParams }: { searchParams: Promise<{ paper?: string }> }) {
  const { paper: paperParam } = await searchParams;
  const paper = paperFromParam(paperParam);
  const today = addisToday();
  const [rooms, stays, { tenant }, t, tStay, locale] = await Promise.all([
    listRooms(),
    listBoardStays(today, 1, today),
    getSession(),
    getTranslations("housekeeping"),
    getTranslations("stay"),
    getLocale() as Promise<Locale>,
  ]);
  const rows = housekeepingSheet(rooms, stays, today);
  const lines: ReceiptLine[] = rows.map((r) => ({
    name: `${r.number} ${r.typeName}`,
    qty: r.dirty ? t("dirtyMark") : "",
    amount: r.task === "afterDeparture" && !r.departed ? t("afterDepartureWaiting") : t(`task.${r.task}`),
  }));
  const broken = roomsToFix(rooms);
  const count = (task: string) => rows.filter((r) => r.task === task).length;

  return (
    <div className={cn("grid gap-4", paper === 80 ? "max-w-md" : "max-w-sm")}>
      <div className="grid gap-2 print:hidden">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      <PaperSwitch href="/housekeeping" paper={paper} label={tStay("paperWidth")} />
      <ReceiptPreview
        paper={paper}
        tenantName={tenant.name}
        title={t("printTitle")}
        dateLabel={formatEthiopianDate(today, locale)}
        details={[t("columns")]}
        lines={lines}
        totals={[
          { label: t("totals.readyForArrival"), amount: String(count("readyForArrival")) },
          { label: t("totals.afterDeparture"), amount: String(count("afterDeparture")) },
          { label: t("totals.clean"), amount: String(count("clean")) },
          { label: t("totals.stayover"), amount: String(count("stayover")) },
          { label: t("totals.all"), amount: String(rows.length) },
        ]}
        extra={
          broken.length > 0 ? (
            <div className="grid gap-0.5">
              <p className="font-bold">{t("toFix")}</p>
              {broken.map((r) => (
                <p key={r.number} className="break-words">
                  <span className="num font-bold">{r.number}</span> {r.toFix}
                </p>
              ))}
            </div>
          ) : undefined
        }
        footer={rows.length === 0 ? t("empty") : undefined}
      />
      <div className="flex flex-wrap gap-2 print:hidden">
        <PrintButton label={t("print")} />
        <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "bg-card")}>
          {t("back")}
        </Link>
      </div>
    </div>
  );
}
