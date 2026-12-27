"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { payTogetherAction, type PayTogetherState } from "@/actions/pay-together";
import { PayFields } from "@/components/hotel/pay-fields";
import { Button } from "@/components/ui/button";
import { steadily } from "@/lib/galmee/steady";
import { owedTogether, splitPayment, type RoomOwing } from "@/lib/pay-together";
import { typedNumber } from "@/lib/galmee/typed-number";

/** One payment for all rooms of a guest, this room first. */
export function PayTogether({ rooms }: { rooms: RoomOwing[] }) {
  const t = useTranslations("stay");
  const tErr = useTranslations("errors");
  const [state, setState] = useState<PayTogetherState>();
  const [clientRef, setClientRef] = useState(() => crypto.randomUUID());
  const [pending, start] = useTransition();
  const owed = owedTogether(rooms);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const amount = typedNumber(String(data.amount)) ?? NaN;
    const parts = splitPayment(amount, rooms);
    if (!parts) return setState({ error: amount > owed ? "overpayment" : "bad_amount" });
    start(
      steadily(async () => {
        const answer = await payTogetherAction({ parts, method: data.method, reference: data.reference, clientRef });
        // An answer came, so whatever is paid next is a new payment. Without one the same reference is sent again.
        setClientRef(crypto.randomUUID());
        setState(answer);
      }),
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <p className="text-sm text-muted-foreground">{t("togetherHint")}</p>
      {owed > 0 ? <PayFields key={owed} id="together" label={t("amount")} owed={owed} start={String(owed)} /> : null}
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {tErr(state.error)}
        </p>
      ) : null}
      {state?.done ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("payDone")}
        </p>
      ) : null}
      {owed > 0 ? (
        <Button type="submit" size="lg" variant="outline" disabled={pending} aria-busy={pending}>
          {t("payAction")}
        </Button>
      ) : null}
    </form>
  );
}
