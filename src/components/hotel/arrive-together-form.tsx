"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { hotelErrorKey } from "@/lib/hotel-errors";
import { QueueClosedError } from "@/lib/galmee/offline-sync";
import { useBilling } from "@/lib/galmee/use-billing";
import { getOffline } from "@/lib/offline";
import { checkInRpcArgs } from "@/lib/offline-money";
import { cn } from "@/lib/utils";

type Room = { id: string; roomNumber: string };
type Answer = { kind: "in" } | { kind: "waiting" } | { kind: "refused"; error: string };

/**
 * One sheet for all rooms of a group: the document once, another number where somebody else answers for a room. Every room
 * is its own call with its own reference, sent at once or kept on this phone like a single check-in; what was refused is
 * named, and sending again repeats only that.
 */
export function ArriveTogetherForm({ stay, rooms, children }: { stay: string; rooms: Room[]; children: React.ReactNode }) {
  const t = useTranslations("together");
  const tStay = useTranslations("stay");
  const tErr = useTranslations("errors");
  const router = useRouter();
  const { locked } = useBilling();
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(rooms.map((r) => r.id)));
  const [refs] = useState(() => new Map(rooms.map((r) => [r.id, crypto.randomUUID()])));
  const [answers, setAnswers] = useState<ReadonlyMap<string, Answer>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const settled = (id: string) => ["in", "waiting"].includes(answers.get(id)?.kind ?? "");
  const chosen = rooms.filter((r) => picked.has(r.id) && !settled(r.id));
  const waiting = rooms.some((r) => answers.get(r.id)?.kind === "waiting");
  const left = rooms.filter((r) => !settled(r.id));

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const calls = chosen.map((r) => ({ id: r.id, args: checkInRpcArgs({ ...form, stay: r.id, idNumber: form[`id-${r.id}`]?.trim() || form.idNumber, clientRef: refs.get(r.id) }) }));
    if (calls.length === 0 || calls.some((c) => !c.args)) return setError("form");
    setError(null);
    start(async () => {
      const next = new Map(answers);
      for (const { id, args } of calls) {
        try {
          const res = await getOffline().engine.callOrQueue("ht_set_guest_id", args!);
          next.set(id, res.status === "rejected" ? { kind: "refused", error: hotelErrorKey(res.error.message) } : { kind: res.status === "queued" ? "waiting" : "in" });
        } catch (e) {
          setError(e instanceof QueueClosedError ? "locked" : "generic");
          break;
        }
        setAnswers(new Map(next));
      }
      if (rooms.every((r) => next.get(r.id)?.kind === "in")) router.push(`/stays/${stay}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      {children}
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-lg font-semibold">{t("rooms")}</legend>
        <p className="text-sm text-muted-foreground">{t("ownHint")}</p>
        <ul className="divide-y rounded-md border bg-card">
          {rooms.map((r) => {
            const answer = answers.get(r.id);
            const on = picked.has(r.id);
            return (
              <li key={r.id} className="grid gap-2 p-3">
                {answer && answer.kind !== "refused" ? (
                  <p className="flex min-h-12 flex-wrap items-center justify-between gap-2">
                    <span className="num font-semibold">{tStay("siblingRoom", { number: r.roomNumber })}</span>
                    <span className="text-sm text-muted-foreground">{t(answer.kind)}</span>
                  </p>
                ) : (
                  <>
                    <label className="num flex min-h-12 cursor-pointer items-center gap-3 font-semibold">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) =>
                          setPicked((before) => {
                            const next = new Set(before);
                            if (e.target.checked) next.add(r.id);
                            else next.delete(r.id);
                            return next;
                          })
                        }
                        className="size-5 shrink-0 accent-[var(--night)]"
                      />
                      {tStay("siblingRoom", { number: r.roomNumber })}
                    </label>
                    {on ? (
                      <div className="grid gap-2">
                        <Label htmlFor={`id-${r.id}`} className="font-normal">{t("ownId")}</Label>
                        <Input id={`id-${r.id}`} name={`id-${r.id}`} aria-label={`${tStay("siblingRoom", { number: r.roomNumber })}: ${t("ownId")}`} autoComplete="off" minLength={2} maxLength={40} />
                      </div>
                    ) : null}
                    {answer ? <p role="alert" className="text-sm text-destructive">{tErr(answer.error)}</p> : null}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>
      {locked || error ? (
        <p role="alert" className="text-sm text-destructive">
          {tErr(locked ? "locked" : (error ?? "generic"))}
        </p>
      ) : null}
      {waiting ? (
        <p role="status" className="rounded-md border border-dashed p-3 text-sm">
          {tStay("checkInQueued")}
        </p>
      ) : null}
      {left.length > 0 ? (
        <Button type="submit" size="lg" disabled={pending || locked || chosen.length === 0} aria-busy={pending}>
          {t("arriveSave", { count: chosen.length })}
        </Button>
      ) : (
        <Link href={`/stays/${stay}`} className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-auto min-h-12 bg-card whitespace-normal")}>
          {t("back")}
        </Link>
      )}
    </form>
  );
}
