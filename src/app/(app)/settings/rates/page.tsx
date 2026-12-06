import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, ChevronLeft, CircleOff } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { addRatePlanAction, makeRatePlanDefaultAction, setRatePlanActiveAction, setRatePlanPriceAction } from "@/actions/settings";
import { StatusBadge } from "@/components/galmee/status-badge";
import { ActionForm } from "@/components/hotel/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import { listRatePlans } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

export default async function RatesPage() {
  const { profile } = await getSession();
  if (profile.role === "staff") redirect("/");
  const [groups, t, tSettings, locale] = await Promise.all([
    listRatePlans(),
    getTranslations("rates"),
    getTranslations("settings"),
    getLocale() as Promise<Locale>,
  ]);

  return (
    <div className="grid max-w-xl gap-6">
      <div className="grid gap-2">
        <Link href="/settings" className="inline-flex min-h-12 w-fit items-center gap-1 text-sm font-semibold text-primary">
          <ChevronLeft aria-hidden className="size-4" />
          {t("back")}
        </Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>

      {groups.length === 0 ? <p className="text-muted-foreground">{tSettings("noTypes")}</p> : null}

      {groups.map((group) => (
        <section key={group.typeId} className="grid gap-3" aria-labelledby={`type-${group.typeId}`}>
          <h2 id={`type-${group.typeId}`} className="text-lg font-semibold">
            {group.typeName}
          </h2>
          {group.plans.length === 0 ? <p className="text-muted-foreground">{t("noRates")}</p> : null}
          <ul className="grid gap-2">
            {group.plans.map((plan) => (
              <li key={plan.id} className={plan.active ? "grid gap-3 rounded-md border bg-card p-3" : "grid gap-3 rounded-md border border-dashed p-3"}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{plan.name}</span>
                  <span className="flex items-center gap-2">
                    {plan.isDefault ? (
                      <StatusBadge tone="ok" icon={CheckCircle2}>
                        {t("usual")}
                      </StatusBadge>
                    ) : !plan.active ? (
                      <StatusBadge tone="neutral" icon={CircleOff}>
                        {t("off")}
                      </StatusBadge>
                    ) : null}
                    <span className="num font-semibold">{formatBirr(plan.rate, locale)}</span>
                  </span>
                </div>
                <ActionForm action={setRatePlanPriceAction} submitLabel={t("save")} doneLabel={t("saved")} variant="outline">
                  <input type="hidden" name="plan" value={plan.id} />
                  <div className="grid gap-2">
                    <Label htmlFor={`rate-${plan.id}`}>{t("price")}</Label>
                    <Input id={`rate-${plan.id}`} name="rate" inputMode="decimal" defaultValue={plan.rate} required />
                  </div>
                </ActionForm>
                {plan.isDefault ? null : (
                  <div className="flex flex-wrap gap-2">
                    <form action={makeRatePlanDefaultAction.bind(null, plan.id)}>
                      <Button type="submit" variant="outline" className="h-12 bg-card">
                        {t("makeUsual")}
                      </Button>
                    </form>
                    <form action={setRatePlanActiveAction.bind(null, plan.id, !plan.active)}>
                      <Button type="submit" variant="ghost" className="h-12">
                        {plan.active ? t("switchOff") : t("switchOn")}
                      </Button>
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <details className="rounded-md border bg-card p-3">
            <summary className="flex min-h-10 cursor-pointer items-center font-semibold">{t("addTitle", { type: group.typeName })}</summary>
            <ActionForm action={addRatePlanAction} submitLabel={t("add")} doneLabel={t("added")} className="mt-3 grid gap-3">
              <input type="hidden" name="roomType" value={group.typeId} />
              <div className="grid gap-2">
                <Label htmlFor={`name-${group.typeId}`}>{t("name")}</Label>
                <Input
                  id={`name-${group.typeId}`}
                  name="name"
                  autoComplete="off"
                  required
                  maxLength={80}
                  aria-describedby={`name-hint-${group.typeId}`}
                />
                <p id={`name-hint-${group.typeId}`} className="text-sm text-muted-foreground">
                  {t("nameHint")}
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`new-rate-${group.typeId}`}>{t("price")}</Label>
                <Input id={`new-rate-${group.typeId}`} name="rate" inputMode="decimal" required />
              </div>
            </ActionForm>
          </details>
        </section>
      ))}
    </div>
  );
}
