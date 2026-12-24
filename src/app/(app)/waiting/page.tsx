import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Clock } from "lucide-react";
import { addWaitingAction, dropWaitingAction } from "@/actions/waitlist";
import { EmptyState } from "@/components/galmee/empty-state";
import { ActionForm } from "@/components/hotel/action-form";
import { DateField, SelectField } from "@/components/hotel/fields";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { askedDays } from "@/lib/free-rooms";
import { addDays, addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { listRoomTypes } from "@/server/dal/hotel";
import { listWaiting } from "@/server/dal/waitlist";

/** Who asked for days on which the house was full, and for whom a room is free now. */
export default async function WaitingPage({ searchParams }: { searchParams: Promise<{ checkIn?: string; checkOut?: string }> }) {
  const params = await searchParams;
  const today = addisToday();
  const { checkIn, checkOut } = askedDays(params.checkIn, params.checkOut, today, addDays);
  const [waiting, types, t, ts, tf, locale] = await Promise.all([
    listWaiting(today), listRoomTypes(), getTranslations("waiting"), getTranslations("stay"), getTranslations("freeRooms"), getLocale() as Promise<Locale>,
  ]);
  if (!waiting) notFound();
  const day = (d: string) => formatEthiopianDate(d, locale, { withEra: false });

  return (
    <div className="grid max-w-xl grid-cols-1 gap-5">
      <Link href="/rooms/free" className="flex h-12 items-center gap-2 justify-self-start text-sm text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {tf("title")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>
      {waiting.length === 0 ? (
        <EmptyState icon={Clock} message={t("empty")} />
      ) : (
        <ul className="grid gap-3">
          {waiting.map((w) => (
            <li key={w.id} className="grid gap-2 rounded-md border bg-card p-3">
              <div className="grid gap-0.5">
                <h2 className="font-bold break-words">{w.guestName}</h2>
                <p className="num">{day(w.checkIn)} → {day(w.checkOut)}</p>
                <p className="text-sm text-muted-foreground">{[tf("people", { count: w.adults }), w.typeName ?? t("anyType"), t("asked", { date: day(w.askedAt) })].join(" · ")}</p>
                {w.note ? <p className="text-sm break-words">{w.note}</p> : null}
                {w.guestPhone ? <a href={`tel:${w.guestPhone}`} className="num inline-flex min-h-11 w-fit items-center text-primary underline underline-offset-4">{w.guestPhone}</a> : null}
              </div>
              {w.free.length > 0 ? (
                <div className="grid gap-2">
                  <p className="text-sm font-semibold text-money-in">{t("freeNow")}</p>
                  <ul aria-label={t("freeNow")} className="flex flex-wrap gap-2">
                    {w.free.slice(0, 12).map((r) => (
                      <li key={r.id}>
                        <Link href={`/stays/new?room=${r.id}&in=${w.checkIn}&out=${w.checkOut}&waiting=${w.id}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "num min-h-12 min-w-14")}>
                          <span className="sr-only">{tf("bookRoom")} </span>
                          {r.number}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t("stillFull")}</p>
              )}
              <ActionForm action={dropWaitingAction} submitLabel={t("drop")} variant="outline">
                <input type="hidden" name="id" value={w.id} />
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
      <section className="grid gap-3" aria-labelledby="add">
        <h2 id="add" className="text-lg font-semibold">{t("addTitle")}</h2>
        <ActionForm key={`${checkIn}${checkOut}`} action={addWaitingAction} submitLabel={t("save")} doneLabel={t("saved")}>
          <div className="grid gap-2">
            <Label htmlFor="guestName">{ts("guestName")}</Label>
            <Input id="guestName" name="guestName" autoComplete="off" required minLength={2} maxLength={120} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="guestPhone">{ts("guestPhone")}</Label>
            <Input id="guestPhone" name="guestPhone" type="tel" inputMode="tel" autoComplete="off" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <DateField name="checkIn" label={ts("checkIn")} defaultValue={checkIn} min={today} />
            <DateField name="checkOut" label={ts("checkOut")} defaultValue={checkOut} min={today} />
          </div>
          <SelectField name="roomType" label={t("type")} defaultValue="" options={[{ value: "", label: t("anyType") }, ...types.map((x) => ({ value: x.id, label: x.name }))]} />
          <div className="grid gap-2">
            <Label htmlFor="adults">{ts("adults")}</Label>
            <Input id="adults" name="adults" type="number" inputMode="numeric" min={1} max={20} defaultValue={1} required className="num w-24" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="note">{t("note")}</Label>
            <Input id="note" name="note" autoComplete="off" maxLength={200} />
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
