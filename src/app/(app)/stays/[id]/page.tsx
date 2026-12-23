import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import {
  cancelStayAction,
  changeStayAction,
  checkOutAction,
  reverseChargeAction,
} from "@/actions/stays";
import { ActionForm } from "@/components/hotel/action-form";
import { DateField, SelectField } from "@/components/hotel/fields";
import { IdPhotoField } from "@/components/hotel/id-photo-field";
import { IdPhotoView } from "@/components/hotel/id-photo-view";
import { CheckInForm } from "@/components/hotel/check-in-form";
import { MethodFields } from "@/components/hotel/method-fields";
import { DepositPanel } from "@/components/hotel/deposit-panel";
import { MoneyForm } from "@/components/hotel/money-form";
import { ReopenStay } from "@/components/hotel/reopen-stay";
import { UndoPayment } from "@/components/hotel/undo-payment";
import { StayWaitingBox } from "@/components/hotel/stay-waiting";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatClock } from "@/lib/clock";
import { formatBirr } from "@/lib/money";
import { addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { getDepositSettings, getStayDeposit } from "@/server/dal/deposits";
import { listStayChanges } from "@/server/dal/stay-changes";
import { listStayReopens } from "@/server/dal/stay-reopens";
import { getRegisterSuggestions, getStay, listRooms, listSiblingStays } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { uuidParam } from "@/server/validation";

const ID_TYPES = ["kebele", "national", "passport", "driving", "other"] as const;
const KINDS = ["food", "drink", "laundry", "other"] as const;

export default async function StayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidParam.safeParse(id).success) notFound();
  const [stay, { profile, tenant }, t, tCard, locale] = await Promise.all([
    getStay(id),
    getSession(),
    getTranslations("stay"),
    getTranslations("regCard"),
    getLocale() as Promise<Locale>,
  ]);
  if (!stay) notFound();

  const birr = (n: number) => formatBirr(n, locale);
  const today = addisToday();
  const day = (iso: string) => formatEthiopianDate(iso, locale, { withEra: false });
  const canManage = profile.role !== "staff";
  const { totals } = stay;
  const canCheckIn = stay.status === "reserved" && stay.checkIn <= today;
  const [deposit, depositSettings] = stay.status === "reserved" ? await Promise.all([getStayDeposit(id), getDepositSettings()]) : [null, null];
  const open = stay.status === "reserved" || stay.status === "in_house";
  const rooms = await listRooms();
  const changes = await listStayChanges(id, rooms);
  const reopens = await listStayReopens(id);
  // Only on the day of the check-out; later the nights cannot be told apart any more. The database checks the same.
  const canReopen = canManage && reopens !== null && stay.status === "checked_out" && stay.checkedOutAt !== null && addisToday(new Date(stay.checkedOutAt)) === today;
  const siblings = open ? await listSiblingStays(stay) : [];
  const suggestions = canCheckIn ? await getRegisterSuggestions() : null;

  return (
    <div className="grid max-w-xl gap-4">
      <header className="grid gap-1">
        <Link href={`/rooms/${stay.roomId}`} prefetch={false} className="inline-flex min-h-11 w-fit items-center text-sm text-primary underline underline-offset-4">
          {t("roomLine", { number: stay.roomNumber, type: stay.roomTypeName })}
        </Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{stay.guestName}</h1>
        <p className="num">
          {formatEthiopianDate(stay.checkIn, locale)} → {formatEthiopianDate(stay.checkOut, locale)}
        </p>
        <p className="font-medium">{t(`statuses.${stay.status}`)}</p>
        {stay.guestPhone ? (
          <a href={`tel:${stay.guestPhone}`} className="num w-fit text-primary underline underline-offset-4">
            {stay.guestPhone}
          </a>
        ) : null}
      </header>

      <Card>
        <CardContent className="grid gap-2 p-4">
          <dl className="num grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            <dt>{t("nightsLine", { nights: totals.nights, rate: birr(stay.nightlyRate) })}</dt>
            <dd className="text-right">{birr(totals.room)}</dd>
            <dt>{t("charges")}</dt>
            <dd className="text-right">{birr(totals.charges)}</dd>
            <dt>{t("paid")}</dt>
            <dd className="text-right">{birr(totals.paid)}</dd>
            <dt className="font-semibold">{t("balance")}</dt>
            <dd className={totals.balance > 0 ? "text-right text-xl font-semibold text-destructive" : "text-right text-xl font-semibold"}>
              {birr(totals.balance)}
            </dd>
          </dl>
        </CardContent>
      </Card>

      <StayWaitingBox stayId={stay.id} balance={totals.balance} />

      {siblings.length > 0 ? (
        <section className="grid gap-2" aria-labelledby="siblings">
          <h2 id="siblings" className="text-lg font-semibold">{t("siblingsTitle")}</h2>
          <ul className="divide-y rounded-md border bg-card">
            {siblings.map((s) => (
              <li key={s.id}>
                <Link href={`/stays/${s.id}`} prefetch={false} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 hover:bg-accent">
                  <span className="grid min-w-0">
                    <span className="font-semibold">{t("siblingRoom", { number: s.roomNumber })}</span>
                    <span className="num text-sm text-muted-foreground">{day(s.checkIn)} → {day(s.checkOut)}</span>
                  </span>
                  <span className={cn("num shrink-0 font-semibold", s.balance > 0 && "text-destructive")}>{birr(s.balance)}</span>
                </Link>
              </li>
            ))}
            <li className="num flex items-center justify-between gap-3 p-3 font-bold">
              <span>{t("siblingsTotal", { count: siblings.length + 1 })}</span>
              <span>{birr(siblings.reduce((n, s) => n + Math.round(s.balance * 100), Math.round(totals.balance * 100)) / 100)}</span>
            </li>
          </ul>
        </section>
      ) : null}
      {open ? (
        <Link href={`/stays/new?with=${stay.id}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-12 bg-card whitespace-normal")}>
          {t("anotherRoom")}
        </Link>
      ) : null}

      {changes.enabled && open ? (
        <details className="rounded-md border bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{t("changeTitle")}</summary>
          <div className="border-t p-4">
            <ActionForm
              key={`${stay.checkIn}|${stay.checkOut}|${stay.roomId}|${stay.nightlyRate}`}
              action={changeStayAction}
              submitLabel={t("changeSave")}
              variant="outline"
            >
              <input type="hidden" name="stay" value={stay.id} />
              {stay.status === "reserved" ? <DateField name="checkIn" id="changeIn" label={t("checkIn")} defaultValue={stay.checkIn} min={today} /> : null}
              <DateField name="checkOut" id="changeOut" label={t("checkOut")} defaultValue={stay.checkOut} min={today} />
              <SelectField
                name="room"
                label={t("room")}
                defaultValue={stay.roomId}
                options={rooms.filter((r) => r.inService || r.id === stay.roomId).map((r) => ({ value: r.id, label: `${r.number} · ${r.typeName}` }))}
              />
              {canManage ? (
                <div className="grid gap-2">
                  <Label htmlFor="changeRate">{t("changeRate")}</Label>
                  <Input id="changeRate" name="nightlyRate" inputMode="decimal" defaultValue={stay.nightlyRate} autoComplete="off" className="num" />
                </div>
              ) : null}
              <p className="text-sm text-muted-foreground">{t(stay.status === "in_house" ? "changeHintIn" : "changeHint")}</p>
            </ActionForm>
          </div>
        </details>
      ) : null}

      {canReopen ? <ReopenStay stay={stay.id} /> : null}

      {changes.rows.length > 0 || reopens?.length ? (
        <section className="grid gap-2" aria-labelledby="changes">
          <h2 id="changes" className="text-lg font-semibold">{t("changesTitle")}</h2>
          <ul className="divide-y rounded-md border bg-card text-sm">
            {(reopens ?? []).map((r) => (
              <li key={r.id} className="grid gap-0.5 p-3">
                <span className="break-words">{t("reopened", { reason: r.reason })}</span>
                {r.balance > 0 ? <span>{t("reopenedDebt", { amount: birr(r.balance) })}</span> : null}
                <span className="text-muted-foreground">{[r.by, `${day(r.at)} ${formatClock(r.at)}`].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
            {changes.rows.map((c) => (
              <li key={c.id} className="grid gap-0.5 p-3">
                {c.checkIn ? <span>{t("checkIn")}: {day(c.checkIn.from)} → {day(c.checkIn.to)}</span> : null}
                {c.checkOut ? <span>{t("checkOut")}: {day(c.checkOut.from)} → {day(c.checkOut.to)}</span> : null}
                {c.room ? <span>{t("room")}: {c.room.from} → {c.room.to}</span> : null}
                {c.rate ? <span>{t("changeRateShort")}: {birr(c.rate.from)} → {birr(c.rate.to)}</span> : null}
                <span className="text-muted-foreground">
                  {[c.by, `${day(c.at)} ${formatClock(c.at)}`].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {depositSettings ? (
        <DepositPanel
          stay={stay.id}
          hasPhone={Boolean(stay.guestPhone)}
          firstNight={stay.nightlyRate}
          deposit={deposit}
          settings={depositSettings}
          canManage={canManage}
        />
      ) : null}

      {stay.status === "in_house" || stay.status === "checked_out" ? (
        <Link href={`/stays/${stay.id}/receipt`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>
          {t("printReceipt")}
        </Link>
      ) : null}

      {stay.status === "reserved" || stay.status === "in_house" ? (
        <Link href={`/stays/${stay.id}/card`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-12 bg-card whitespace-normal")}>
          {tCard("link")}
        </Link>
      ) : null}

      {canManage && stay.hasIdPhoto ? <IdPhotoView stay={stay.id} guestName={stay.guestName} /> : null}

      {canCheckIn && suggestions ? (
        <section className="grid gap-2" aria-labelledby="checkin">
          <h2 id="checkin" className="text-lg font-semibold">{t("checkInTitle")}</h2>
          <CheckInForm submitLabel={t("checkInAction")}>
            <input type="hidden" name="stay" value={stay.id} />
            <SelectField name="idType" label={t("idType")} defaultValue="kebele" options={ID_TYPES.map((v) => ({ value: v, label: t(`idTypes.${v}`) }))} />
            <div className="grid gap-2">
              <Label htmlFor="idNumber">{t("idNumber")}</Label>
              <Input id="idNumber" name="idNumber" autoComplete="off" required minLength={2} maxLength={40} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="nationality">{t("nationality")}</Label>
              <Input id="nationality" name="nationality" autoComplete="off" maxLength={60} defaultValue={stay.nationality ?? t("nationalityDefault")} />
            </div>
            <fieldset className="grid gap-3 rounded-lg border border-border p-3">
              <legend className="px-1 text-sm font-medium">{t("registerTitle")}</legend>
              <p className="text-sm text-muted-foreground">{t("registerHint")}</p>
              <SuggestInput name="comingFrom" label={t("comingFrom")} options={suggestions.comingFrom} />
              <SuggestInput name="goingTo" label={t("goingTo")} options={suggestions.goingTo} />
              <SuggestInput name="purpose" label={t("purpose")} options={suggestions.purpose} />
            </fieldset>
            <IdPhotoField tenant={tenant.id} stay={stay.id} />
          </CheckInForm>
        </section>
      ) : null}

      {stay.status === "in_house" ? (
        <section className="grid gap-2" aria-labelledby="checkout">
          <h2 id="checkout" className="text-lg font-semibold">{t("checkOutTitle")}</h2>
          <ActionForm action={checkOutAction} submitLabel={t("checkOutAction")}>
            <input type="hidden" name="stay" value={stay.id} />
            <div className="grid gap-2">
              <Label htmlFor="coAmount">{t("amountNow")}</Label>
              <Input id="coAmount" name="amount" inputMode="decimal" defaultValue={Math.max(totals.balance, 0)} required />
            </div>
            <MethodFields id="checkout" />
            {canManage ? (
              <label className="flex min-h-12 items-center gap-3">
                <input type="checkbox" name="leaveBalance" className="size-5 accent-[var(--night)]" />
                <span>{t("leaveBalance")}</span>
              </label>
            ) : null}
          </ActionForm>
        </section>
      ) : null}

      {stay.status === "in_house" || stay.status === "reserved" ? (
        <section className="grid gap-2" aria-labelledby="pay">
          <h2 id="pay" className="text-lg font-semibold">{t("payTitle")}</h2>
          <MoneyForm rpc="ht_pay_stay" submitLabel={t("payAction")} doneLabel={t("payDone")}>
            <input type="hidden" name="stay" value={stay.id} />
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="payAmount">{t("amount")}</Label>
                <Input id="payAmount" name="amount" inputMode="decimal" required />
              </div>
              <MethodFields id="pay" />
            </div>
          </MoneyForm>
        </section>
      ) : null}

      {stay.payments.length > 0 ? (
        <section className="grid gap-2" aria-labelledby="payments">
          <h2 id="payments" className="text-lg font-semibold">{t("paymentsTitle")}</h2>
          <ul className="divide-y rounded-md border bg-card">
            {stay.payments.map((p) => (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 p-3">
                <span className="grid min-w-0">
                  <span className="font-medium">{p.method ? (t.has(`methods.${p.method}`) ? t(`methods.${p.method}`) : p.method) : t("paid")}{p.reference ? <span className="num text-sm font-normal text-muted-foreground"> {p.reference}</span> : null}</span>
                  <span className="num text-sm text-muted-foreground">{day(p.createdAt)} {formatClock(p.createdAt)}</span>
                  {p.undone ? <span className="text-sm break-words text-destructive">{t("undone", { reason: p.undone.reason, date: day(p.undone.at) })}</span> : null}
                </span>
                <span className={cn("num", p.undone && "line-through")}>{birr(p.amount)}</span>
                {canManage && open && !p.undone ? <UndoPayment stay={stay.id} payment={p.id} label={birr(p.amount)} /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {stay.status === "in_house" ? (
        <section className="grid gap-2" aria-labelledby="charge">
          <h2 id="charge" className="text-lg font-semibold">{t("chargeTitle")}</h2>
          <MoneyForm rpc="ht_add_charge" submitLabel={t("chargeAction")} doneLabel={t("chargeDone")}>
            <input type="hidden" name="stay" value={stay.id} />
            <div className="grid grid-cols-2 gap-3">
              <SelectField name="kind" label={t("kind")} defaultValue="food" options={KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
              <div className="grid gap-2">
                <Label htmlFor="chargeAmount">{t("amount")}</Label>
                <Input id="chargeAmount" name="amount" inputMode="decimal" required />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="description">{t("description")}</Label>
              <Input id="description" name="description" autoComplete="off" maxLength={200} />
            </div>
          </MoneyForm>
        </section>
      ) : null}

      {stay.charges.length > 0 ? (
        <section className="grid gap-2" aria-labelledby="charges">
          <h2 id="charges" className="text-lg font-semibold">{t("charges")}</h2>
          <ul className="divide-y rounded-md border bg-card">
            {stay.charges.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="font-medium">{t(`kinds.${c.kind}`)}</div>
                  {c.description ? <div className="truncate text-sm text-muted-foreground">{c.description}</div> : null}
                </div>
                <div className="flex items-center gap-2">
                  <span className="num">{birr(c.amount)}</span>
                  {canManage && c.reversible && stay.status === "in_house" ? (
                    <form action={reverseChargeAction.bind(null, stay.id, c.id)}>
                      <Button type="submit" variant="ghost" size="sm" className="h-12 text-destructive">
                        {t("reverse")}
                      </Button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {stay.status === "reserved" ? (
        <section className="grid gap-2" aria-labelledby="cancel">
          <h2 id="cancel" className="text-lg font-semibold">{t("cancelTitle")}</h2>
          <ActionForm action={cancelStayAction} submitLabel={t("cancelAction")} variant="destructive">
            <input type="hidden" name="stay" value={stay.id} />
            <label className="flex min-h-12 items-center gap-3">
              <input type="checkbox" name="noShow" className="size-5 accent-[var(--night)]" />
              <span>{t("noShow")}</span>
            </label>
          </ActionForm>
        </section>
      ) : null}
    </div>
  );
}

/** Plain text input with the hotel's recent values offered as browser suggestions. */
function SuggestInput({ name, label, options }: { name: string; label: string; options: string[] }) {
  const listId = `${name}-recent`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} autoComplete="off" maxLength={80} list={options.length ? listId : undefined} />
      {options.length ? (
        <datalist id={listId}>
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      ) : null}
    </div>
  );
}
