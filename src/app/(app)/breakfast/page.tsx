import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ReceiptPreview, type ReceiptLine } from "@/components/galmee/receipt-preview";
import { PaperSwitch, paperFromParam } from "@/components/hotel/paper-switch";
import { PrintButton } from "@/components/hotel/print-button";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { addDays, addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { getBreakfastList } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { registerDaySchema } from "@/server/validation";

/** The kitchen's breakfast list for one morning, on the 58 or 80 mm roll. */
export default async function BreakfastPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; paper?: string }>;
}) {
  const { date, paper: paperParam } = await searchParams;
  const paper = paperFromParam(paperParam);
  const today = addisToday();
  const parsed = registerDaySchema.safeParse(date);
  const day = parsed.success && parsed.data <= today ? parsed.data : today;
  const here = day === today ? "/breakfast" : `/breakfast?date=${day}`;
  const withPaper = (d: string) => `/breakfast?date=${d}${paper === 80 ? "&paper=80" : ""}`;

  const [list, { tenant }, t, tStay, locale] = await Promise.all([
    getBreakfastList(day),
    getSession(),
    getTranslations("breakfast"),
    getTranslations("stay"),
    getLocale() as Promise<Locale>,
  ]);

  const people = (adults: number, children: number) => (children > 0 ? `${adults}+${children}` : String(adults));
  const lines: ReceiptLine[] = list.rows.map((r) => ({
    name: `${r.room} ${r.guest}`,
    qty: people(r.adults, r.children),
    amount: r.leavesToday ? t("leaves") : "",
  }));

  return (
    <div className={cn("grid gap-4", paper === 80 ? "max-w-md" : "max-w-sm")}>
      <div className="grid gap-2 print:hidden">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
        <nav className="flex flex-wrap gap-2" aria-label={t("morning")}>
          <Link href={withPaper(addDays(day, -1))} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>
            {t("previous")}
          </Link>
          {day < today ? (
            <Link href={withPaper(addDays(day, 1))} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>
              {t("next")}
            </Link>
          ) : null}
        </nav>
      </div>
      <PaperSwitch href={here} paper={paper} label={tStay("paperWidth")} />
      <ReceiptPreview
        paper={paper}
        tenantName={tenant.name}
        title={t("printTitle")}
        dateLabel={formatEthiopianDate(day, locale)}
        details={[t("columns")]}
        lines={lines}
        totals={[
          { label: t("rooms"), amount: String(list.rooms) },
          { label: t("adults"), amount: String(list.adults) },
          { label: t("children"), amount: String(list.children) },
          { label: t("total"), amount: String(list.adults + list.children) },
        ]}
        footer={list.rows.length === 0 ? t("empty") : undefined}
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
