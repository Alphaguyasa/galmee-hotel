"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { leaveTogetherAction } from "@/actions/leave-together";
import { Button } from "@/components/ui/button";
import { steadily } from "@/lib/galmee/steady";
import type { TogetherRoom } from "@/lib/rooms-together";

/** Rooms of one guest that are paid: tick and close them in one go, then one bill for all of them. */
export function LeaveTogether({ stay, ready, due }: { stay: string; ready: Pick<TogetherRoom, "id" | "roomNumber">[]; due: string[] }) {
  const t = useTranslations("together");
  const tStay = useTranslations("stay");
  const tErr = useTranslations("errors");
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(due));
  const [refused, setRefused] = useState<{ number: string; error: string }[]>([]);
  const [pending, start] = useTransition();
  const chosen = ready.filter((r) => picked.has(r.id));

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    start(
      steadily(async () => {
        const answer = await leaveTogetherAction({ stay, rooms: chosen.map((r) => r.id) });
        setRefused((answer?.refused ?? []).map((x) => ({ number: ready.find((r) => r.id === x.stay)?.roomNumber ?? "", error: x.error })));
      }),
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {ready.map((r) => (
          <label key={r.id} className="num inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 font-semibold has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
            <input
              type="checkbox"
              checked={picked.has(r.id)}
              onChange={(e) =>
                setPicked((before) => {
                  const next = new Set(before);
                  if (e.target.checked) next.add(r.id);
                  else next.delete(r.id);
                  return next;
                })
              }
              className="size-5 accent-[var(--night)]"
            />
            {tStay("siblingRoom", { number: r.roomNumber })}
          </label>
        ))}
      </div>
      {refused.length > 0 ? (
        <ul role="alert" className="grid gap-1 text-sm text-destructive">
          {refused.map((r) => (
            <li key={r.number}>
              {r.number ? `${tStay("siblingRoom", { number: r.number })}: ` : null}
              {tErr(r.error)}
            </li>
          ))}
        </ul>
      ) : null}
      <Button type="submit" size="lg" disabled={pending || chosen.length === 0} aria-busy={pending}>
        {t("leaveSave", { count: chosen.length })}
      </Button>
    </form>
  );
}
