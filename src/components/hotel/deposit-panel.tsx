import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCircle2, Clock, TimerOff } from "lucide-react";
import { cancelDepositAction, confirmDepositAction, requestDepositAction } from "@/actions/deposits";
import { StatusBadge } from "@/components/galmee/status-badge";
import { ActionForm } from "@/components/hotel/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatClock } from "@/lib/clock";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";
import type { DepositDTO, DepositSettingsDTO } from "@/server/dal/deposits";
import { TapForm } from "@/components/galmee/tap-form";

/** On a reservation: ask for a Telebirr deposit, note when it arrived, or stop waiting for it. */
export async function DepositPanel({
  stay,
  hasPhone,
  firstNight,
  deposit,
  settings,
  canManage,
}: {
  stay: string;
  hasPhone: boolean;
  firstNight: number;
  deposit: DepositDTO | null;
  settings: DepositSettingsDTO;
  canManage: boolean;
}) {
  const [t, locale] = await Promise.all([getTranslations("deposit"), getLocale() as Promise<Locale>]);
  const birr = (n: number) => formatBirr(n, locale);
  const when = (ts: string) => `${formatEthiopianDate(ts, locale, { withEra: false })} ${formatClock(ts)}`;

  return (
    <section className="grid gap-3 rounded-md border bg-card p-4" aria-labelledby="deposit">
      <h2 id="deposit" className="text-lg font-semibold">
        {t("title")}
      </h2>
      {deposit?.status === "paid" ? (
        <div className="grid justify-items-start gap-1">
          <StatusBadge tone="ok" icon={CheckCircle2}>
            {t("paid", { amount: birr(deposit.amount) })}
          </StatusBadge>
          <p className="num text-sm text-muted-foreground">
            {deposit.code} · {deposit.txnRef}
          </p>
        </div>
      ) : deposit?.status === "requested" ? (
        <>
          <div className="grid justify-items-start gap-1.5">
            <StatusBadge tone="warn" icon={Clock}>
              {t("waiting", { amount: birr(deposit.amount) })}
            </StatusBadge>
            <p>
              {t("code")} <span className="num font-bold">{deposit.code}</span>
            </p>
            <p className="text-sm text-muted-foreground">{t("until", { when: when(deposit.expiresAt) })}</p>
          </div>
          <ActionForm action={confirmDepositAction} submitLabel={t("confirm")}>
            <input type="hidden" name="stay" value={stay} />
            <input type="hidden" name="deposit" value={deposit.id} />
            <div className="grid gap-2">
              <Label htmlFor="txnRef">{t("txnRef")}</Label>
              <Input id="txnRef" name="txnRef" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} className="num" aria-describedby="txn-hint" />
              <p id="txn-hint" className="text-sm text-muted-foreground">
                {t("txnHint")}
              </p>
            </div>
          </ActionForm>
          <TapForm action={cancelDepositAction.bind(null, stay, deposit.id)}>
            <Button type="submit" variant="ghost" className="h-auto min-h-11 justify-start px-0 text-left whitespace-normal underline underline-offset-4">
              {t("stop")}
            </Button>
          </TapForm>
        </>
      ) : (
        <>
          {deposit?.status === "expired" ? (
            <StatusBadge tone="warn" icon={TimerOff}>
              {t("expired", { amount: birr(deposit.amount) })}
            </StatusBadge>
          ) : null}
          {!settings.telebirrNumber ? (
            <p className="text-sm">
              {t("noNumber")}{" "}
              {canManage ? (
                <Link href="/settings#deposits" className="font-medium text-primary underline underline-offset-4">
                  {t("openSetup")}
                </Link>
              ) : null}
            </p>
          ) : !hasPhone ? (
            <p className="text-sm">{t("noPhone")}</p>
          ) : (
            <ActionForm action={requestDepositAction} submitLabel={t("ask")} variant="outline">
              <input type="hidden" name="stay" value={stay} />
              <div className="grid gap-2">
                <Label htmlFor="depositAmount">{t("amount")}</Label>
                <Input id="depositAmount" name="amount" inputMode="decimal" autoComplete="off" className="num" defaultValue={settings.amount ?? firstNight} aria-describedby="deposit-hint" />
                <p id="deposit-hint" className="text-sm text-muted-foreground">
                  {t("hint", { hours: settings.hours })}
                </p>
              </div>
            </ActionForm>
          )}
        </>
      )}
    </section>
  );
}
