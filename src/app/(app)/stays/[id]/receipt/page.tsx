import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ReceiptPreview } from "@/components/galmee/receipt-preview";
import { PaperLang } from "@/components/hotel/paper-lang";
import { PaperSwitch, paperFromParam } from "@/components/hotel/paper-switch";
import { PrintButton } from "@/components/hotel/print-button";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { guestDate, paperLang } from "@/lib/guest-date";
import { buildFolio, folioText, telegramShareUrl, type FolioLabels } from "@/lib/folio";
import { formatBirr } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getStay } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { uuidParam } from "@/server/validation";


export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paper?: string; lang?: string }>;
}) {
  const [{ id }, { paper: paperParam, lang: langParam }] = await Promise.all([params, searchParams]);
  const paper = paperFromParam(paperParam);
  if (!uuidParam.safeParse(id).success) notFound();
  const [stay, { tenant }, ts, tCommon, screen] = await Promise.all([
    getStay(id),
    getSession(),
    getTranslations("stay"),
    getTranslations("common"),
    getLocale() as Promise<Locale>,
  ]);
  if (!stay) notFound();
  // The paper is for the guest, the screen for reception.
  const locale = paperLang(langParam, screen);
  const t = await getTranslations({ locale, namespace: "stay" });
  const here = `/stays/${id}/receipt`;

  const labels: FolioLabels = {
    title: t("receipt"),
    number: (ref) => t("receiptNo", { ref }),
    room: (number, type) => t("roomLine", { number, type }),
    nights: (nights, rate) => t("nightsLine", { nights, rate }),
    chargeKind: (kind) => t(`kinds.${kind}`),
    roomTotal: t("roomTotal"),
    extras: t("extras"),
    paidOn: (date) => t("paidOn", { date }),
    paid: t("paid"),
    balance: t("balance"),
    thanks: t("thanks"),
  };
  const folio = buildFolio(
    stay,
    labels,
    {
      birr: (n) => formatBirr(n, locale),
      date: (d) => guestDate(d, locale),
      shortDate: (d) => guestDate(d, locale, { withEra: false }),
    },
    new Date(),
  );

  return (
    <div className={cn("grid gap-4", paper === 80 ? "max-w-md" : "max-w-sm")}>
      <p className="text-sm text-muted-foreground print:hidden">{ts("receiptHint")}</p>
      <PaperSwitch href={locale === screen ? here : `${here}?lang=${locale}`} paper={paper} label={ts("paperWidth")} />
      <PaperLang href={paper === 80 ? `${here}?paper=80` : here} lang={locale} label={tCommon("language")} />
      <div lang={locale}>
        <ReceiptPreview
          paper={paper}
          tenantName={tenant.name}
          title={folio.title}
          dateLabel={folio.dateLabel}
          details={[folio.number, ...folio.details]}
          lines={folio.lines}
          totals={folio.totals}
          footer={folio.footer}
        />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 print:hidden">
        <PrintButton label={ts("print")} />
        <a
          href={telegramShareUrl(folioText(folio, tenant.name))}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "bg-card")}
        >
          {ts("sendTelegram")}
        </a>
      </div>
    </div>
  );
}
