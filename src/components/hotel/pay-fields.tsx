"use client";

import { typedNumber } from "@/lib/galmee/typed-number";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CashGiven } from "@/components/galmee/cash-given";
import { MethodFields } from "@/components/hotel/method-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";

/** Amount and way of paying of a stay: all that is owed in one tap, and the change for cash. */
export function PayFields({ id, label, owed, start = "" }: { id: string; label: string; owed: number; start?: string }) {
  const t = useTranslations("stay");
  const locale = useLocale() as Locale;
  const [text, setText] = useState(start);
  const [method, setMethod] = useState("cash");
  const box = useRef<HTMLDivElement>(null);
  const birr = (n: number) => formatBirr(n, locale);

  // The form empties itself after a recorded payment; fields kept here must follow.
  useEffect(() => {
    const form = box.current?.closest("form");
    const empty = () => setText("");
    form?.addEventListener("reset", empty);
    return () => form?.removeEventListener("reset", empty);
  }, []);

  const amount = typedNumber(text) ?? 0;
  return (
    <div ref={box} className="grid grid-cols-2 gap-3">
      <div className="grid content-start gap-2">
        <Label htmlFor={`${id}Amount`}>{label}</Label>
        <Input id={`${id}Amount`} name="amount" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} className="num" required />
      </div>
      <MethodFields id={id} onMethod={setMethod} />
      {owed > 0 && amount !== owed ? (
        <Button type="button" variant="outline" className="col-span-full h-auto min-h-12 justify-self-start whitespace-normal" onClick={() => setText(String(owed))}>
          {t("payAll", { amount: birr(owed) })}
        </Button>
      ) : null}
      {method === "cash" && amount > 0 ? (
        <div className="col-span-full">
          <CashGiven key={amount} total={amount} lang={locale} birr={birr} />
        </div>
      ) : null}
    </div>
  );
}
