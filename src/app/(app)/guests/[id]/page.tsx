import Link from "next/link";
import { IdPhotoView } from "@/components/hotel/id-photo-view";
import { notFound } from "next/navigation";
import { editGuestAction, payBalanceAction } from "@/actions/guests";
import { ActionForm } from "@/components/hotel/action-form";
import { MethodFields } from "@/components/hotel/method-fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { maskIdNumber } from "@/lib/guest-register";
import { formatBirr } from "@/lib/money";
import { getGuest, getStatement } from "@/server/dal/hotel";
import { voidStrings } from "@/lib/galmee/repayment-void";
import { getStatementMarks } from "@/server/dal/repayment-voids";
import { getSession } from "@/server/dal/session";
import { uuidParam } from "@/server/validation";

const STAYS_SHOWN = 30;

export default async function GuestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ all?: string }> }) {
  const [{ id }, { all }] = await Promise.all([params, searchParams]);
  if (!uuidParam.safeParse(id).success) notFound();
  const [guest, statement, marks, { profile }, t, tStay, locale] = await Promise.all([
    getGuest(id),
    getStatement(id),
    getStatementMarks(id),
    getSession(),
    getTranslations("guests"),
    getTranslations("stay"),
    getLocale() as Promise<Locale>,
  ]);
  if (!guest) notFound();
  // Reception sees ID numbers in full only on the stay's check-in and the printed register.
  const showId = (n: string) => (profile.role === "staff" ? maskIdNumber(n) : n);
  const canSeePhotos = profile.role === "owner" || profile.role === "manager";
  const v = voidStrings(locale);
  const stays = all ? guest.stays : guest.stays.slice(0, STAYS_SHOWN);
  return (
    <div className="grid max-w-xl gap-4">
      <header className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{guest.name}</h1>
        {guest.phone ? (
          <a href={`tel:${guest.phone}`} className="num w-fit text-primary underline underline-offset-4">
            {guest.phone}
          </a>
        ) : null}
        {guest.balance > 0 ? (
          <p className="num font-semibold text-destructive">{t("owes", { amount: formatBirr(guest.balance, locale) })}</p>
        ) : null}
      </header>

      {canSeePhotos ? (
        <details className="rounded-md border bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-3 font-semibold">{t("editTitle")}</summary>
          <div className="border-t p-3">
            <ActionForm key={`${guest.name}|${guest.phone}`} action={editGuestAction} submitLabel={t("editSave")} doneLabel={t("editDone")} variant="outline">
              <input type="hidden" name="customer" value={guest.id} />
              <div className="grid gap-2">
                <Label htmlFor="editName">{tStay("guestName")}</Label>
                <Input id="editName" name="name" defaultValue={guest.name} autoComplete="off" minLength={2} maxLength={120} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="editPhone">{tStay("guestPhone")}</Label>
                <Input id="editPhone" name="phone" type="tel" inputMode="tel" defaultValue={guest.phone ?? ""} autoComplete="off" className="num" />
              </div>
              <p className="text-sm text-muted-foreground">{t("editHint")}</p>
            </ActionForm>
          </div>
        </details>
      ) : null}

      {statement.balance > 0 ? (
        <section className="grid gap-2 rounded-md border bg-card p-3" aria-labelledby="pay">
          <h2 id="pay" className="text-lg font-semibold">{t("payTitle")}</h2>
          {/* A fresh client_ref on every render: a double tap records one payment; after it the page re-renders. */}
          <ActionForm key={statement.lines.length} action={payBalanceAction} submitLabel={t("payAction")} doneLabel={t("payDone")}>
            <input type="hidden" name="customer" value={guest.id} />
            <input type="hidden" name="clientRef" value={crypto.randomUUID()} />
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="payAmount">{tStay("amountNow")}</Label>
                <Input id="payAmount" name="amount" inputMode="decimal" defaultValue={statement.balance} className="num" required />
              </div>
              <MethodFields id="pay" />
            </div>
          </ActionForm>
        </section>
      ) : null}

      {statement.lines.length > 0 ? (
        <details className="rounded-md border bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-3 font-semibold">
            {t("statement", { count: statement.lines.length })}
          </summary>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-1 font-medium">{t("statementDate")}</th>
                <th className="px-1 py-1 text-right font-medium">{t("statementAmount")}</th>
                <th className="px-3 py-1 text-right font-medium">{t("statementBalance")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[...statement.lines].reverse().map((l) => {
                const mark = marks?.get(l.id);
                const undone = mark?.kind === "voided" || mark?.kind === "correction" ? mark : null;
                return (
                <tr key={l.id} className={undone ? "text-muted-foreground" : undefined}>
                  <td className="px-3 py-2">
                    <span className="num">{formatEthiopianDate(l.at, locale, { withEra: false })}</span>
                    <span className="block text-xs text-muted-foreground">
                      {undone ? (undone.kind === "voided" ? v.voided : v.correction) : l.reopened ? t("lineReopened") : l.type === "debt" ? t("lineDebt") : t("lineRepayment")}
                    </span>
                    {undone?.kind === "correction" ? (
                      <span className="block text-xs break-words text-muted-foreground">{[undone.reason, undone.by ? v.by(undone.by) : null].filter(Boolean).join(" · ")}</span>
                    ) : null}
                    {canSeePhotos && mark?.kind === "repayment" ? (
                      <Link href={`/guests/${guest.id}/repayments/${mark.paymentId}`} prefetch={false} className="inline-flex min-h-11 items-center text-xs text-primary underline underline-offset-4">
                        {v.correct}
                      </Link>
                    ) : null}
                    {l.stayId ? (
                      <Link href={`/stays/${l.stayId}`} className="text-xs text-primary underline underline-offset-4">
                        {t("openStay")}
                      </Link>
                    ) : null}
                  </td>
                  <td className={`num px-1 py-2 text-right whitespace-nowrap ${undone?.kind === "voided" ? "line-through" : undone || l.reopened ? "" : l.type === "debt" ? "text-owed" : "text-money-in"}`}>
                    {l.type === "debt" ? "+" : "−"}
                    {formatBirr(l.amount, locale)}
                  </td>
                  <td className="num px-3 py-2 text-right font-semibold whitespace-nowrap">{formatBirr(l.balanceAfter, locale)}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t p-3">
            <Link href={`/guests/${guest.id}/statement`} className="inline-flex min-h-12 items-center font-semibold text-primary underline underline-offset-4">
              {t("statementPrint")}
            </Link>
          </div>
        </details>
      ) : null}
      <h2 className="text-lg font-semibold">{t("stays")}</h2>
      {guest.stays.length === 0 ? (
        <p className="text-muted-foreground">{t("noStays")}</p>
      ) : (
        <ul className="divide-y rounded-md border bg-card">
          {stays.map((s) => (
            <li key={s.id}>
              <Link href={`/stays/${s.id}`} className="grid gap-0.5 p-3 hover:bg-accent">
                <span className="font-medium">{tStay("roomLine", { number: s.roomNumber, type: tStay(`statuses.${s.status}`) })}</span>
                <span className="num text-sm text-muted-foreground">
                  {formatEthiopianDate(s.checkIn, locale)} → {formatEthiopianDate(s.checkOut, locale)}
                </span>
                {s.idNumber ? (
                  <span className="num text-sm text-muted-foreground">
                    {tStay(`idTypes.${s.idType ?? "other"}`)}: {showId(s.idNumber)}
                  </span>
                ) : null}
              </Link>
              {canSeePhotos && s.hasIdPhoto ? (
                <div className="px-3 pb-3">
                  <IdPhotoView stay={s.id} guestName={guest.name} compact />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {stays.length < guest.stays.length ? (
        <Link href={`/guests/${guest.id}?all=1`} prefetch={false} scroll={false} className="inline-flex min-h-12 w-fit items-center font-semibold text-primary underline underline-offset-4">
          {t("allStays", { count: guest.stays.length })}
        </Link>
      ) : null}
    </div>
  );
}
