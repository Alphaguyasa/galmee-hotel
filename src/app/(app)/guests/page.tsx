import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FileUp, MessageSquareText, Search, Users } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { ListRow, ListSheet } from "@/components/galmee/list-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Locale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import { getOwedTotal, searchGuests } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

export default async function GuestsPage({ searchParams }: { searchParams: Promise<{ q?: string; owing?: string; all?: string }> }) {
  const query = await searchParams;
  const q = (query.q ?? "").slice(0, 80);
  const owing = query.owing === "1";
  const [{ guests, more }, owed, { profile }, t, tImport, tm, locale] = await Promise.all([
    searchGuests(q, { owing, all: query.all === "1" }),
    getOwedTotal(),
    getSession(),
    getTranslations("guests"),
    getTranslations("guestImport"),
    getTranslations("guestMessages"),
    getLocale() as Promise<Locale>,
  ]);
  return (
    <div className="grid max-w-xl gap-4">
      <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
      {profile.role !== "staff" ? (
        <Link href="/guests/import" className="inline-flex min-h-12 w-fit items-center gap-2 text-primary underline underline-offset-4">
          <FileUp aria-hidden className="size-5 shrink-0" />
          {tImport("link")}
        </Link>
      ) : null}
      <form role="search" className="flex gap-2">
        <Input name="q" type="search" defaultValue={q} placeholder={t("searchPlaceholder")} aria-label={t("search")} />
        <Button type="submit" size="icon" aria-label={t("search")}>
          <Search aria-hidden />
        </Button>
        {owing ? <input type="hidden" name="owing" value="1" /> : null}
      </form>
      {owed.guests > 0 || owing ? (
        <Link
          href={owing ? "/guests" : "/guests?owing=1"}
          prefetch={false}
          className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border bg-card px-4 py-2 hover:bg-accent"
        >
          <span className="grid">
            <span className="font-semibold">{t("owing", { count: owed.guests })}</span>
            <span className="text-sm text-primary underline underline-offset-4">{owing ? t("showEveryone") : t("showOwing")}</span>
          </span>
          <span className="num font-bold text-owed">{formatBirr(owed.amount, locale)}</span>
        </Link>
      ) : null}
      {owing && guests.length > 0 ? (
        <Link href="/messages?about=owed" prefetch={false} className="inline-flex min-h-12 w-fit items-center gap-2 text-primary underline underline-offset-4">
          <MessageSquareText aria-hidden className="size-5 shrink-0" />
          {tm("fromOwed")}
        </Link>
      ) : null}
      {guests.length === 0 ? (
        <EmptyState icon={Users} message={q ? t("noMatch") : owing ? t("nobodyOwes") : t("empty")} />
      ) : (
        <ListSheet>
          {guests.map((g) => (
            <ListRow
              key={g.id}
              href={`/guests/${g.id}`}
              title={g.name}
              sub={g.phone ? <span className="num">{g.phone}</span> : undefined}
              right={
                g.balance > 0 ? (
                  <span className="num font-semibold text-owed">{formatBirr(g.balance, locale)}</span>
                ) : undefined
              }
            />
          ))}
        </ListSheet>
      )}
      {more ? (
        <p className="text-sm text-muted-foreground">
          {t("firstOnly", { count: guests.length })}{" "}
          <Link href={`/guests?${new URLSearchParams({ ...(q ? { q } : {}), all: "1" })}`} prefetch={false} scroll={false} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
            {t("showAll")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
