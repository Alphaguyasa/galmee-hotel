"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/config";
import { daysBetween, formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";
import { stayRate, type RoomTypeRatesDTO } from "@/lib/rate-plans";

type FormValues = { room: string; checkIn: string; checkOut: string; ratePlan: string; nightlyRate: string };

function read(form: HTMLFormElement): FormValues {
  const v = (name: string) => {
    const el = form.elements.namedItem(name);
    return el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el.value : "";
  };
  return { room: v("room"), checkIn: v("checkIn"), checkOut: v("checkOut"), ratePlan: v("ratePlan"), nightlyRate: v("nightlyRate") };
}

/**
 * Under the new-stay form: which nightly rate this stay will get and the total for the nights,
 * updated as reception changes the room, the dates or the rate. The database decides on save the same way.
 */
export function StayRatePreview({ rooms, groups }: { rooms: { roomId: string; typeId: string }[]; groups: RoomTypeRatesDTO[] }) {
  const t = useTranslations("stay");
  const locale = useLocale() as Locale;
  const ref = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<FormValues | null>(null);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const update = () => setValues(read(form));
    update();
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    return () => {
      form.removeEventListener("input", update);
      form.removeEventListener("change", update);
    };
  }, []);

  let body: React.ReactNode = null;
  if (values) {
    const typeId = rooms.find((r) => r.roomId === values.room)?.typeId;
    const r = stayRate({ groups, typeId, checkIn: values.checkIn, chosenPlanId: values.ratePlan, override: values.nightlyRate });
    const valid = /^\d{4}-\d{2}-\d{2}$/;
    const nights = valid.test(values.checkIn) && valid.test(values.checkOut) ? daysBetween(values.checkOut, values.checkIn) : 0;
    if (r.kind === "none") {
      body = <p className="text-sm text-destructive">{t("previewNone")}</p>;
    } else {
      const why =
        r.kind === "override"
          ? t("previewOverride")
          : r.kind === "season"
            ? t("previewSeason", { name: r.planName, until: r.seasonTo ? formatEthiopianDate(r.seasonTo, locale, { withEra: false }) : "" })
            : r.kind === "chosen"
              ? t("previewChosen", { name: r.planName })
              : t("previewUsual");
      body = (
        <>
          <p className="font-semibold">
            <span className="num">{t("previewRate", { rate: formatBirr(r.rate, locale) })}</span>
          </p>
          <p className="text-sm text-muted-foreground">{why}</p>
          {nights > 0 ? (
            <p className="num text-sm">{t("previewTotal", { nights, total: formatBirr(Math.round(r.rate * 100 * nights) / 100, locale) })}</p>
          ) : null}
        </>
      );
    }
  }

  return (
    <div ref={ref} aria-live="polite" className="grid gap-1 rounded-md border bg-card p-3">
      {body}
    </div>
  );
}
