"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { reversePaymentAction } from "@/actions/stays";
import { ActionForm } from "@/components/hotel/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UNDO_REASONS } from "@/lib/stay-payments";

/** "Undo" on one payment, with a reason; owner and managers. */
export function UndoPayment({ stay, payment, label }: { stay: string; payment: string; label: string }) {
  const t = useTranslations("stay");
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof UNDO_REASONS)[number] | "">("");
  const [other, setOther] = useState("");
  const text = reason === "other" ? other : reason ? t(`undoReasons.${reason}`) : "";
  if (!open)
    return (
      <Button type="button" variant="ghost" size="sm" className="h-12 text-destructive" aria-label={`${t("reverse")}: ${label}`} onClick={() => setOpen(true)}>
        {t("reverse")}
      </Button>
    );
  return (
    <div className="col-span-full grid gap-3 rounded-md border p-3">
      <p className="text-sm">{t("undoHint")}</p>
      <ActionForm action={reversePaymentAction} submitLabel={t("undoSave")} variant="destructive">
        <input type="hidden" name="stay" value={stay} />
        <input type="hidden" name="payment" value={payment} />
        <input type="hidden" name="reason" value={text} />
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("undoWhy")}</legend>
          {UNDO_REASONS.map((r) => (
            <label key={r} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border bg-card px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-accent">
              <input type="radio" name="choice" checked={reason === r} onChange={() => setReason(r)} className="size-5 shrink-0 accent-[var(--night)]" />
              {t(`undoReasons.${r}`)}
            </label>
          ))}
          {reason === "other" ? <Input aria-label={t("undoOther")} placeholder={t("undoOther")} value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} /> : null}
        </fieldset>
      </ActionForm>
      <Button type="button" variant="outline" className="bg-card" onClick={() => setOpen(false)}>
        {t("undoKeep")}
      </Button>
    </div>
  );
}
