import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { CashDaySheet } from "@/components/galmee/cash-day-sheet";
import { PrintButton } from "@/components/hotel/print-button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { cashDayStrings } from "@/lib/galmee/cash-day";
import { formatBirr } from "@/lib/money";
import { addDays, addisToday } from "@/lib/room-board";
import { listCashMoves } from "@/server/dal/cash-moves";
import { getCashDay } from "@/server/dal/cash-day";
import { getSession } from "@/server/dal/session";
import { registerDaySchema } from "@/server/validation";

/** The day's money for a shift hand-over: owner and manager see everyone, reception sees its own. */
export default async function CashDayPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const today = addisToday();
  const parsed = registerDaySchema.safeParse((await searchParams).day);
  const day = parsed.success && parsed.data <= today ? parsed.data : today;
  const [{ cash, names, mine }, moves, { tenant }, t, tDesk, locale] = await Promise.all([
    getCashDay(day),
    listCashMoves(day, day),
    getSession(),
    getTranslations("stay"),
    getTranslations("desk"),
    getLocale() as Promise<Locale>,
  ]);
  const href = (d: string) => (d === today ? "/desk/cash" : `/desk/cash?day=${d}`);

  return (
    <div className="grid max-w-xl grid-cols-1 gap-3">
      <Link href="/desk" className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary print:hidden">
        <ChevronLeft className="size-4" aria-hidden />
        {tDesk("title")}
      </Link>
      <CashDaySheet
        lang={locale}
        cash={cash}
        day={day}
        business={tenant.name}
        dayLabel={formatEthiopianDate(day, locale)}
        previousHref={href(addDays(day, -1))}
        nextHref={day === today ? null : href(addDays(day, 1))}
        mine={mine}
        names={names}
        moves={moves}
        movesHref="/money-out"
        methodName={(key) => (t.has(`methods.${key}`) ? t(`methods.${key}`) : null)}
        currentLabel={tDesk("staysMoney")}
        birr={(n) => formatBirr(n, locale)}
        printButton={<PrintButton label={cashDayStrings(locale).print} />}
      />
    </div>
  );
}
