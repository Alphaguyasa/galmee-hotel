"use client";

import { useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SelectField } from "@/components/hotel/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import type { UsualCharge } from "@/lib/usual-charges";

const KINDS = ["food", "drink", "laundry", "other"] as const;

/** What an extra charge is and costs; the hotel's usual extras fill the fields in one tap. */
export function ChargeFields({ usual }: { usual: UsualCharge[] }) {
  const t = useTranslations("stay");
  const locale = useLocale() as Locale;
  const box = useRef<HTMLDivElement>(null);

  function fill(c: UsualCharge) {
    const form = box.current?.closest("form");
    const set = (name: string, value: string) => {
      const field = form?.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value;
    };
    set("kind", c.kind);
    set("amount", String(c.amount));
    set("description", c.description);
  }

  return (
    <div ref={box} className="grid gap-3">
      {usual.length > 0 ? (
        <ul aria-label={t("usualCharges")} className="flex flex-wrap gap-2">
          {usual.map((c) => (
            <li key={`${c.kind} ${c.description}`} className="max-w-full">
              <Button type="button" variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal" onClick={() => fill(c)}>
                <span className="min-w-0 break-words">{c.description}</span> <span className="num font-normal text-muted-foreground">{formatBirr(c.amount, locale)}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <SelectField name="kind" label={t("kind")} defaultValue="food" options={KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
        <div className="grid gap-2">
          <Label htmlFor="chargeAmount">{t("amount")}</Label>
          <Input id="chargeAmount" name="amount" inputMode="decimal" className="num" required />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="description">{t("description")}</Label>
        <Input id="description" name="description" autoComplete="off" maxLength={200} />
      </div>
    </div>
  );
}
