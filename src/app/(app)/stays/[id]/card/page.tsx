import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { PaperLang } from "@/components/hotel/paper-lang";
import { PrintButton } from "@/components/hotel/print-button";
import type { Locale } from "@/i18n/config";
import { guestDate, paperLang } from "@/lib/guest-date";
import { formatBirr } from "@/lib/money";
import { getStay, getStayTravel } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { uuidParam } from "@/server/validation";

/** The registration card a guest signs at check-in, filled from the stay; what is not known yet is left as a line to write on. */
export default async function RegistrationCardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const [{ id }, { lang }] = await Promise.all([params, searchParams]);
  if (!uuidParam.safeParse(id).success) notFound();
  const [stay, travel, { tenant }, tCard, tCommon, screen] = await Promise.all([
    getStay(id),
    getStayTravel(id),
    getSession(),
    getTranslations("regCard"),
    getTranslations("common"),
    getLocale() as Promise<Locale>,
  ]);
  if (!stay || stay.status === "cancelled" || stay.status === "no_show") notFound();
  // The guest signs it, so it is in a language the guest reads.
  const locale = paperLang(lang, screen);
  const [t, ts, tr] = await Promise.all([
    getTranslations({ locale, namespace: "regCard" }),
    getTranslations({ locale, namespace: "stay" }),
    getTranslations({ locale, namespace: "register" }),
  ]);
  const date = (iso: string) => (locale === "en" ? guestDate(iso, locale) : `${guestDate(iso, locale)} (${iso})`);
  const birr = (n: number) => formatBirr(n, locale);

  const guest: [string, string | null][] = [
    [ts("guestName"), stay.guestName],
    [t("phone"), stay.guestPhone],
    [tr("nationality"), stay.nationality],
    [ts("idType"), stay.idType && ts.has(`idTypes.${stay.idType}`) ? ts(`idTypes.${stay.idType}`) : null],
    [ts("idNumber"), stay.idNumber],
    [tr("comingFrom"), travel.comingFrom],
    [tr("goingTo"), travel.goingTo],
    [tr("purpose"), travel.purpose],
  ];
  const room: [string, string | null][] = [
    [ts("room"), `${stay.roomNumber} · ${stay.roomTypeName}`],
    [ts("checkIn"), date(stay.checkIn)],
    [ts("checkOut"), date(stay.checkOut)],
    [t("people"), t("peopleValue", { adults: stay.adults, children: stay.children })],
    [t("price"), ts("nightsLine", { nights: stay.totals.nights, rate: birr(stay.nightlyRate) })],
    [ts("roomTotal"), birr(stay.totals.room)],
    [ts("paid"), birr(stay.totals.paid)],
  ];

  return (
    <div className="grid max-w-2xl grid-cols-1 gap-4">
      <Link href={`/stays/${id}`} className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary print:hidden">
        <ChevronLeft className="size-4" aria-hidden />
        {stay.guestName}
      </Link>
      <PaperLang href={`/stays/${id}/card`} lang={locale} label={tCommon("language")} />
      <article lang={locale} className="grid gap-5 rounded-md border bg-card p-4 md:p-6 print:border-0 print:p-12">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3">
          <p className="text-xl font-bold break-words">{tenant.name}</p>
          <h1 className="font-semibold">{t("title")}</h1>
        </header>
        <Fields rows={guest} blank={t("blank")} />
        <Fields rows={room} blank={t("blank")} />
        <p className="text-sm">{t("agree")}</p>
        <div className="grid grid-cols-2 gap-8 pt-12">
          <p className="border-t border-foreground pt-1 text-sm">{t("guestSignature")}</p>
          <p className="border-t border-foreground pt-1 text-sm">{tr("signature")}</p>
        </div>
      </article>
      <PrintButton label={tCard("print")} />
    </div>
  );
}

function Fields({ rows, blank }: { rows: [string, string | null][]; blank: string }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 print:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="grid content-start gap-0.5">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          {value ? (
            <dd className="num font-semibold break-words">{value}</dd>
          ) : (
            <dd className="h-6 border-b border-foreground/60">
              <span className="sr-only">{blank}</span>
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
