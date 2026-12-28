import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { roomToFixAction } from "@/actions/settings";
import { EthDayField } from "@/components/galmee/eth-day-field";
import { ListRow, ListSheet } from "@/components/galmee/list-row";
import { ActionForm } from "@/components/hotel/action-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { addDays, addisToday } from "@/lib/room-board";
import { hadRoomOn, nightsBetween, withStillHere } from "@/lib/room-history";
import { cn } from "@/lib/utils";
import { getRoomHistory, type RoomGuestDTO } from "@/server/dal/room-history";
import { getSession } from "@/server/dal/session";
import { registerDaySchema, uuidParam } from "@/server/validation";

const SHOWN = 30;
const DAYS = 30;

/** One room: who is in it, who is coming, and who had it before, also on a day somebody asks about. */
export default async function RoomPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ on?: string; all?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!uuidParam.safeParse(id).success) notFound();
  const [found, { profile }, t, tStay, tBoard, locale] = await Promise.all([
    getRoomHistory(id), getSession(), getTranslations("roomPage"), getTranslations("stay"), getTranslations("board"), getLocale() as Promise<Locale>,
  ]);
  if (!found) notFound();
  const { room, guests } = found;
  const today = addisToday();
  const on = registerDaySchema.safeParse(query.on).success ? (query.on as string) : "";
  const eth = (d: string) => formatEthiopianDate(d, locale, { withEra: false });

  const current = guests.filter((g) => g.status === "in_house");
  const coming = guests.filter((g) => g.status === "reserved").reverse();
  const before = guests.filter((g) => g.status === "checked_out" || g.status === "moved");
  const shown = query.all === "1" ? before : before.slice(0, SHOWN);
  const were = withStillHere(guests, today).filter((g) => g.status !== "reserved");
  const slept = nightsBetween(were, addDays(today, -DAYS), today);

  const list = (rows: RoomGuestDTO[]) => (
    <ListSheet>
      {rows.map((g) => (
        <ListRow
          key={`${g.stayId}-${g.from}`}
          href={`/stays/${g.stayId}`}
          title={g.guest}
          sub={
            <span className="num">
              {eth(g.from)} → {eth(g.to)}
              {g.status === "moved" ? ` · ${t("moved")}` : ""}
            </span>
          }
        />
      ))}
    </ListSheet>
  );
  const section = (key: string, title: string, rows: RoomGuestDTO[], none: string) => (
    <section className="grid gap-2" aria-labelledby={key}>
      <h2 id={key} className="text-lg font-semibold">{title}</h2>
      {rows.length ? list(rows) : <p className="text-muted-foreground">{none}</p>}
    </section>
  );

  return (
    <div className="grid max-w-xl gap-5">
      <header className="grid gap-1">
        <Link href="/" className="inline-flex min-h-12 w-fit items-center text-sm font-semibold text-primary">{t("back")}</Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold break-words">{tStay("roomLine", { number: room.number, type: room.typeName })}</h1>
        <p className="text-sm text-muted-foreground">
          {[room.inService ? null : tBoard("outOfService"), room.dirty ? tBoard("needsCleaning") : null, t("slept", { nights: slept, days: DAYS })].filter(Boolean).join(" · ")}
        </p>
        {room.toFix ? <p className="font-semibold break-words whitespace-pre-line text-warn">{t("toFix", { what: room.toFix })}</p> : null}
      </header>

      {profile.role === "staff" ? null : (
        <details className="rounded-md border bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{t("toFixTitle")}</summary>
          <div className="border-t p-4">
            <ActionForm key={`${room.toFix}|${room.inService}`} action={roomToFixAction} submitLabel={t("toFixSave")} doneLabel={t("toFixSaved")} variant="outline">
              <input type="hidden" name="room" value={room.id} />
              <div className="grid gap-2">
                <Label htmlFor="toFix">{t("toFixWhat")}</Label>
                <textarea id="toFix" name="toFix" defaultValue={room.toFix ?? ""} maxLength={400} rows={2} aria-describedby="toFixHint" className="w-full rounded-md border border-input bg-card p-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
                <p id="toFixHint" className="text-sm text-muted-foreground">{t("toFixHint")}</p>
              </div>
              <label className="flex min-h-12 cursor-pointer items-center gap-3">
                <input type="checkbox" name="closed" defaultChecked={!room.inService} className="size-5 shrink-0 accent-[var(--night)]" />
                {t("toFixClosed")}
              </label>
              {coming.length > 0 ? <p className="text-sm">{t("toFixComing", { date: eth(coming[0].from) })}</p> : null}
            </ActionForm>
          </div>
        </details>
      )}

      <form className="grid gap-3 rounded-md border bg-card p-4" action={`/rooms/${room.id}`}>
        <EthDayField name="on" label={t("whoOn")} lang={locale} defaultValue={on} max={today} today={today} required={false} />
        <Button type="submit" variant="outline" className="justify-self-start bg-card">{t("find")}</Button>
      </form>

      {on ? (
        <>
          {section("on", t("onDay", { date: eth(on) }), guests.filter((g) => were.some((w) => w.stayId === g.stayId && w.from === g.from && hadRoomOn(w, on))), t("nobodyOn"))}
          <Link href={`/rooms/${room.id}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>{t("showAllGuests")}</Link>
        </>
      ) : (
        <>
          {section("now", t("now"), current, t("free"))}
          {coming.length ? section("coming", t("coming"), coming, "") : null}
          {section("before", t("before"), shown, t("noneBefore"))}
          {shown.length < before.length ? (
            <Link href={`/rooms/${room.id}?all=1`} prefetch={false} scroll={false} className="inline-flex min-h-12 w-fit items-center font-semibold text-primary underline underline-offset-4">
              {t("showEarlier", { count: before.length })}
            </Link>
          ) : null}
        </>
      )}
    </div>
  );
}
