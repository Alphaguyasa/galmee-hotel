import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, MessageSquareText } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { PhoneMessages } from "@/components/galmee/phone-messages";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import type { PhoneMessage } from "@/lib/galmee/phone-messages";
import { comingMessages, lateMessages, MESSAGE_LANGS, owedMessages } from "@/lib/guest-messages";
import { addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { getDeskLists } from "@/server/dal/desk";
import { searchGuests } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

const ABOUT = ["tomorrow", "late", "owed"] as const;
const NONE = { tomorrow: "noneTomorrow", late: "noneLate", owed: "noneOwed" } as const;
const LANG_NAMES = { am: "አማርኛ", om: "Afaan Oromoo", en: "English" } as const;

/** Written and ready, sent from the hotel's own phone one tap at a time. */
export default async function GuestMessagesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, { tenant, userId }, t, tDesk, locale] = await Promise.all([searchParams, getSession(), getTranslations("guestMessages"), getTranslations("desk"), getLocale() as Promise<Locale>]);
  const about = ABOUT.find((a) => a === sp.about) ?? "tomorrow";
  const lang = MESSAGE_LANGS.find((l) => l === sp.lang) ?? locale;
  const today = addisToday();

  let rows: PhoneMessage[];
  if (about === "owed") {
    rows = owedMessages(tenant.name, lang, today, (await searchGuests("", { owing: true })).guests);
  } else {
    const lists = await getDeskLists(today);
    rows = about === "tomorrow" ? comingMessages(tenant.name, lang, lists.tomorrow) : lateMessages(tenant.name, lang, lists.arriving.filter((s) => s.late > 0));
  }
  const chip = (on: boolean) => cn(buttonVariants({ variant: on ? "default" : "outline" }), "h-auto min-h-12 whitespace-normal", !on && "bg-card");

  return (
    <div className="grid max-w-xl grid-cols-1 gap-5">
      <div className="grid gap-1">
        <Link href="/desk" className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary">
          <ChevronLeft className="size-4" aria-hidden />
          {tDesk("title")}
        </Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
      </div>
      <nav aria-label={t("about")} className="flex flex-wrap gap-2">
        {ABOUT.map((a) => (
          <Link key={a} href={`/messages?about=${a}&lang=${lang}`} replace prefetch={false} aria-current={a === about ? "page" : undefined} className={chip(a === about)}>
            {t(a)}
          </Link>
        ))}
      </nav>
      <nav aria-label={t("language")} className="grid gap-1">
        <span className="text-sm text-muted-foreground" aria-hidden>
          {t("language")}
        </span>
        <span className="flex flex-wrap gap-2">
          {MESSAGE_LANGS.map((l) => (
            <Link key={l} href={`/messages?about=${about}&lang=${l}`} replace prefetch={false} lang={l} aria-current={l === lang ? "true" : undefined} className={chip(l === lang)}>
              {LANG_NAMES[l]}
            </Link>
          ))}
        </span>
      </nav>
      <p className="text-muted-foreground">{t(`${about}Intro`)}</p>
      {rows.length === 0 ? <EmptyState icon={MessageSquareText} message={t(NONE[about])} /> : <PhoneMessages groups={[{ title: t(about), rows }]} scope={`hotel:${tenant.id}:${userId}`} today={today} lang={locale} />}
    </div>
  );
}
