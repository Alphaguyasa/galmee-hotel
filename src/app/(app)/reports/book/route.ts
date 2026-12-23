import { getLocale, getTranslations } from "next-intl/server";
import { formatClock } from "@/lib/clock";
import { moneyBook } from "@/lib/galmee/money-book";
import { ethiopianMonthDates, parseEthiopianMonth, parseReportRange, reportRangeDates } from "@/lib/report-range";
import { addisToday } from "@/lib/room-board";
import { roomEarnings } from "@/lib/room-earnings";
import { buildXlsx } from "@/lib/xlsx";
import { listMoney } from "@/server/dal/cash-day";
import { dailyReport, listEarningStays, listOfferRooms } from "@/server/dal/hotel";

/** The days of the report as an Excel file for the accountant: money by day, every payment, and what the rooms earned. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const today = addisToday();
  const month = parseEthiopianMonth(params.get("month"));
  const { from, to } = (month && ethiopianMonthDates(month, today)) || reportRangeDates(parseReportRange(params.get("range")), today);
  const money = await listMoney(from, to);
  if (!money) return new Response("Forbidden", { status: 403 });
  const [days, stays, { types, rooms }, locale, t, tStay, tDesk, tRooms] = await Promise.all([
    dailyReport(from, to), listEarningStays(from, to), listOfferRooms(), getLocale(), getTranslations("reports"), getTranslations("stay"), getTranslations("desk"), getTranslations("roomEarnings"),
  ]);
  const earned = roomEarnings(stays, rooms, from, to);
  const sheets = moneyBook(
    locale,
    money.map((p) => ({ day: addisToday(new Date(p.at)), clock: formatClock(p.at), amount: p.amount, method: p.method, reference: p.reference, forWhat: p.stay ? tDesk("staysMoney") : tDesk("oldBalance"), by: p.by })),
    (key) => (tStay.has(`methods.${key}`) ? tStay(`methods.${key}`) : key),
    [{ title: t("occupied"), values: new Map(days.map((d) => [d.day, d.occupied])) }],
  );
  const file = buildXlsx([
    ...sheets,
    {
      name: tRooms("byType"),
      rows: [
        [tRooms("kindColumn"), tRooms("nightsColumn"), tRooms("earned"), tRooms("perNight")],
        ...earned.types.map((r) => [types.find((x) => x.id === r.key)?.name ?? "", r.nights, r.earned, r.perNight]),
      ],
    },
  ]);
  return new Response(file.buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="hotel-${from}-to-${to}.xlsx"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
