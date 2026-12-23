"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { bookGroupAction } from "@/actions/group-booking";
import { SelectField } from "@/components/hotel/fields";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import type { Offer } from "@/lib/free-rooms";
import { groupTotal } from "@/lib/group-booking";
import { steady } from "@/lib/galmee/steady";
import { formatBirr } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Tick the rooms, one name for all of them. What could not be booked is named, never left out in silence. */
export function GroupForm({ offers, checkIn, checkOut }: { offers: Offer[]; checkIn: string; checkOut: string }) {
  const t = useTranslations("group");
  const tStay = useTranslations("stay");
  const tErr = useTranslations("errors");
  const locale = useLocale() as Locale;
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [clientRef] = useState(() => crypto.randomUUID());
  const [state, formAction, pending] = useActionState(steady(bookGroupAction), undefined);

  const all = offers.flatMap((o) => o.free.map((r) => ({ ...r, typeId: o.typeId, total: o.total })));
  const chosen = all.filter((r) => picked.has(r.id));
  const total = groupTotal(chosen);
  const toggle = (ids: string[], on: boolean) =>
    setPicked((before) => {
      const next = new Set(before);
      for (const id of ids) if (on) next.add(id);
        else next.delete(id);
      return next;
    });

  if (state?.result) {
    const number = (id: string) => all.find((r) => r.id === id)?.number ?? "";
    const { booked, refused } = state.result;
    return (
      <section className="grid gap-4" role="status">
        <h2 className="text-lg font-semibold text-money-in">{t("booked", { count: booked.length })}</h2>
        <ul aria-label={t("bookedList")} className="flex flex-wrap gap-2">
          {booked.map((b) => (
            <li key={b.stay}>
              <Link href={`/stays/${b.stay}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "num min-h-12 min-w-14")}>
                {number(b.room)}
              </Link>
            </li>
          ))}
        </ul>
        {refused.length > 0 ? (
          <div className="grid gap-1 rounded-md border border-urgent/40 bg-urgent/10 p-3">
            <p className="font-semibold text-urgent">{t("notBooked", { count: refused.length })}</p>
            <ul className="grid gap-1 text-sm">
              {refused.map((r) => (
                <li key={r.room}>
                  <strong className="num">{number(r.room)}</strong>: {tErr(r.error)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Link href={`/stays/${booked[0].stay}`} className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-12 whitespace-normal")}>
          {t("openFirst")}
        </Link>
      </section>
    );
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        data.set("clientRef", clientRef);
        startTransition(() => formAction(data));
      }}
    >
      <input type="hidden" name="checkIn" value={checkIn} />
      <input type="hidden" name="checkOut" value={checkOut} />
      {offers.map((o) => {
        const ids = o.free.map((r) => r.id);
        const every = ids.every((id) => picked.has(id));
        return (
          <fieldset key={o.typeId} className="grid gap-3 rounded-md border bg-card p-3">
            <legend className="sr-only">{o.typeName}</legend>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold break-words">{o.typeName}</p>
                <p className="num text-sm text-muted-foreground">{o.nightly === null ? t("noPrice") : t("perNight", { rate: formatBirr(o.nightly, locale) })}</p>
              </div>
              <Button type="button" variant="ghost" className="h-auto min-h-12 shrink-0 underline underline-offset-4" onClick={() => toggle(ids, !every)}>
                {t(every ? "none" : "all", { count: ids.length })}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {o.free.map((r) => (
                <label key={r.id} className="num inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 font-semibold has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
                  <input type="checkbox" name="room" value={`${r.id}:${o.typeId}`} checked={picked.has(r.id)} onChange={(e) => toggle([r.id], e.target.checked)} className="size-5 accent-[var(--night)]" />
                  {r.number}
                </label>
              ))}
            </div>
            {ids.some((id) => picked.has(id)) ? (
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor={`adults-${o.typeId}`}>{t("adultsEach")}</Label>
                <Input id={`adults-${o.typeId}`} name={`adults-${o.typeId}`} type="number" inputMode="numeric" min={1} max={20} defaultValue={o.capacity} required className="num w-20" />
              </div>
            ) : null}
          </fieldset>
        );
      })}
      <div className="grid gap-3">
        <div className="grid gap-2">
          <Label htmlFor="groupName">{t("name")}</Label>
          <Input id="groupName" name="guestName" autoComplete="off" required minLength={2} maxLength={120} aria-describedby="groupNameHint" />
          <p id="groupNameHint" className="text-sm text-muted-foreground">{t("nameHint")}</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="groupPhone">{tStay("guestPhone")}</Label>
          <Input id="groupPhone" name="guestPhone" type="tel" inputMode="tel" autoComplete="off" />
        </div>
        <SelectField name="source" label={tStay("source")} defaultValue="phone" options={(["walk_in", "phone", "website", "other"] as const).map((s) => ({ value: s, label: tStay(`sources.${s}`) }))} />
      </div>
      <p className="flex items-baseline justify-between gap-3 border-t pt-3" aria-live="polite">
        <span className="font-semibold">{t("rooms", { count: chosen.length })}</span>
        {chosen.length > 0 && total !== null ? <span className="num text-xl font-bold">{formatBirr(total, locale)}</span> : null}
      </p>
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {tErr(state.error)}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending || chosen.length === 0} aria-busy={pending}>
        {t("save")}
      </Button>
    </form>
  );
}
