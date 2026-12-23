"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { reopenStayAction } from "@/actions/stays";
import { ActionForm } from "@/components/hotel/action-form";
import { Input } from "@/components/ui/input";
import { REOPEN_REASONS } from "@/lib/stay-payments";

/** A guest checked out by mistake is in the house again: with a reason, on the same day, owner and managers. */
export function ReopenStay({ stay }: { stay: string }) {
  const t = useTranslations("stay");
  const [reason, setReason] = useState<(typeof REOPEN_REASONS)[number] | "">("");
  const [other, setOther] = useState("");
  const text = reason === "other" ? other : reason ? t(`reopenReasons.${reason}`) : "";
  return (
    <details className="rounded-md border bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{t("reopenTitle")}</summary>
      <div className="grid gap-3 border-t p-4">
        <p className="text-sm">{t("reopenHint")}</p>
        <ActionForm action={reopenStayAction} submitLabel={t("reopenSave")}>
          <input type="hidden" name="stay" value={stay} />
          <input type="hidden" name="reason" value={text} />
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{t("undoWhy")}</legend>
            {REOPEN_REASONS.map((r) => (
              <label key={r} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border bg-card px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-accent">
                <input type="radio" name="choice" checked={reason === r} onChange={() => setReason(r)} className="size-5 shrink-0 accent-[var(--night)]" />
                {t(`reopenReasons.${r}`)}
              </label>
            ))}
            {reason === "other" ? <Input aria-label={t("undoOther")} placeholder={t("undoOther")} value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} /> : null}
          </fieldset>
        </ActionForm>
      </div>
    </details>
  );
}
