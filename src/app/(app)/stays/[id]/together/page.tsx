import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { ShareTextButton } from "@/components/galmee/share-text-button";
import { PaperLang } from "@/components/hotel/paper-lang";
import { PrintButton } from "@/components/hotel/print-button";
import type { Locale } from "@/i18n/config";
import { guestDate, paperLang } from "@/lib/guest-date";
import { groupBill } from "@/lib/group-bill";
import { formatBirr } from "@/lib/money";
import { addisToday } from "@/lib/room-board";
import { getSiteSettings, getStay, listRoomBills } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { uuidParam } from "@/server/validation";

/** One bill for a group: every room this guest has at the same time, what it cost, what was paid, what is still owed. */
export default async function GroupBillPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const [{ id }, { lang }] = await Promise.all([params, searchParams]);
  if (!uuidParam.safeParse(id).success) notFound();
  const stay = await getStay(id);
  if (!stay || stay.status === "cancelled" || stay.status === "no_show") notFound();
  const [bills, { tenant }, site, tBill, tCommon, screen] = await Promise.all([
    listRoomBills(stay),
    getSession(),
    getSiteSettings(),
    getTranslations("groupBill"),
    getTranslations("common"),
    getLocale() as Promise<Locale>,
  ]);
  const locale = paperLang(lang, screen);
  const [t, ts] = await Promise.all([getTranslations({ locale, namespace: "groupBill" }), getTranslations({ locale, namespace: "stay" })]);
  const bill = groupBill(bills);
  const birr = (n: number) => formatBirr(n, locale);
  const day = (d: string) => guestDate(d, locale, { withEra: false });
  const totals: [string, number][] = [
    [ts("roomTotal"), bill.room],
    [ts("charges"), bill.charges],
    [ts("paid"), bill.paid],
  ];
  const text = [
    tenant.name,
    stay.guestName,
    ...bill.rooms.map((r) => `${ts("siblingRoom", { number: r.roomNumber })}, ${day(r.checkIn)} – ${day(r.checkOut)}: ${birr((Math.round(r.room * 100) + Math.round(r.charges * 100)) / 100)}`),
    ...totals.map(([name, n]) => `${name}: ${birr(n)}`),
    `${ts("balance")}: ${birr(bill.balance)}`,
  ].join("\n");

  return (
    <div className="grid max-w-2xl grid-cols-1 gap-4">
      <Link href={`/stays/${id}`} className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary print:hidden">
        <ChevronLeft className="size-4" aria-hidden />
        {stay.guestName}
      </Link>
      <PaperLang href={`/stays/${id}/together`} lang={locale} label={tCommon("language")} />
      <article lang={locale} className="grid gap-5 rounded-md border bg-card p-4 md:p-6 print:border-0 print:p-8">
        <header className="grid gap-1 border-b pb-3">
          <p className="text-xl font-bold break-words">{tenant.name}</p>
          {site?.address || site?.phone ? <p className="num text-sm">{[site.address, site.phone].filter(Boolean).join(" · ")}</p> : null}
          <h1 className="pt-2 text-lg font-semibold">{t("title")}</h1>
          <p className="break-words">{stay.guestName}</p>
          <p className="num text-sm text-muted-foreground">{day(addisToday())}</p>
        </header>
        <ul className="num grid gap-3">
          {bill.rooms.map((r) => (
            <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 border-b pb-3 text-sm break-inside-avoid">
              <span className="text-base font-semibold break-words">
                {ts("siblingRoom", { number: r.roomNumber })} · {r.roomTypeName}
              </span>
              <span className="text-right text-base font-semibold">{birr((Math.round(r.room * 100) + Math.round(r.charges * 100)) / 100)}</span>
              <span className="col-span-2 text-muted-foreground">
                {day(r.checkIn)} – {day(r.checkOut)}
              </span>
              <span>{ts("nightsLine", { nights: r.nights, rate: birr(r.nightlyRate) })}</span>
              <span className="text-right">{birr(r.room)}</span>
              {r.charges !== 0 ? (
                <>
                  <span>{ts("charges")}</span>
                  <span className="text-right">{birr(r.charges)}</span>
                </>
              ) : null}
              {r.paid !== 0 ? (
                <>
                  <span>{ts("paid")}</span>
                  <span className="text-right">{birr(r.paid)}</span>
                </>
              ) : null}
            </li>
          ))}
        </ul>
        <dl className="num grid gap-1 break-inside-avoid">
          {totals.map(([name, n]) => (
            <div key={name} className="flex justify-between gap-4">
              <dt>{name}</dt>
              <dd>{birr(n)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 pt-1 text-lg font-bold">
            <dt>{ts("balance")}</dt>
            <dd>{birr(bill.balance)}</dd>
          </div>
        </dl>
        {bill.rooms.some((r) => r.checkOut > addisToday()) ? <p className="text-sm text-muted-foreground">{t("soFar")}</p> : null}
      </article>
      <PrintButton label={tBill("print")} />
      <span className="print:hidden">
        <ShareTextButton lang={screen} label={tBill("share")} text={text} />
      </span>
    </div>
  );
}
