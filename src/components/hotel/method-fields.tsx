"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { selectClass } from "@/components/hotel/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const METHODS = ["cash", "telebirr", "cbe_birr", "bank", "other"] as const;

/** How the guest pays, and the transaction number when it is not cash (it is what the owner matches with the bank or Telebirr). */
export function MethodFields({ id, onMethod }: { id: string; onMethod?: (method: string) => void }) {
  const t = useTranslations("stay");
  const [method, setMethod] = useState<string>("cash");
  const select = useRef<HTMLSelectElement>(null);
  const choose = (m: string) => {
    setMethod(m);
    onMethod?.(m);
  };

  // An emptied form shows "cash" again; the reference field must go with it.
  useEffect(() => {
    const form = select.current?.form;
    const back = () => {
      setMethod("cash");
      onMethod?.("cash");
    };
    form?.addEventListener("reset", back);
    return () => form?.removeEventListener("reset", back);
  }, [onMethod]);

  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-method`}>{t("method")}</Label>
        <select ref={select} id={`${id}-method`} name="method" value={method} onChange={(e) => choose(e.target.value)} className={selectClass}>
          {METHODS.map((m) => (
            <option key={m} value={m}>
              {t(`methods.${m}`)}
            </option>
          ))}
        </select>
      </div>
      {method === "cash" ? (
        <input type="hidden" name="reference" value="" />
      ) : (
        <div className="col-span-full grid gap-2">
          <Label htmlFor={`${id}-reference`}>{t("reference")}</Label>
          <Input id={`${id}-reference`} name="reference" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={80} className="num" />
        </div>
      )}
    </>
  );
}
