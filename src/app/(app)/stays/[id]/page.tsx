import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import {
  cancelStayAction,
  changeStayAction,
  checkOutAction,
  reverseChargeAction,
} from "@/actions/stays";
import { setPeopleAction } from "@/actions/waitlist";
import { ActionForm } from "@/components/hotel/action-form";
import { DateField, SelectField } from "@/components/hotel/fields";
import { IdPhotoField } from "@/components/hotel/id-photo-field";
import { IdPhotoView } from "@/components/hotel/id-photo-view";
import { CheckInForm } from "@/components/hotel/check-in-form";
import { BookingText } from "@/components/hotel/booking-text";
import { ChargeFields } from "@/components/hotel/charge-fields";
import { PayFields } from "@/components/hotel/pay-fields";
import { DepositPanel } from "@/components/hotel/deposit-panel";
import { PayTogether } from "@/components/hotel/pay-together";
import { LeaveTogether } from "@/components/hotel/leave-together";
import { MoneyForm } from "@/components/hotel/money-form";
import { RegisterFields } from "@/components/hotel/register-fields";
import { ReopenStay } from "@/components/hotel/reopen-stay";
import { UndoPayment } from "@/components/hotel/undo-payment";
import { WelcomeText } from "@/components/hotel/welcome-text";
import { StayWaitingBox } from "@/components/hotel/stay-waiting";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatClock } from "@/lib/clock";
import { formatBirr } from "@/lib/money";
import { addDays, addisToday } from "@/lib/room-board";
import { dueToLeave, roomsArriving, roomsLeaving } from "@/lib/rooms-together";
import { proformaStrings } from "@/lib/galmee/proforma";
import { oneMoreNight } from "@/lib/stay-longer";
import { cn } from "@/lib/utils";
import { getDepositSettings, getStayDeposit } from "@/server/dal/deposits";
import { getHouse } from "@/server/dal/house";
import { listStayChanges } from "@/server/dal/stay-changes";
import { listStayReopens } from "@/server/dal/stay-reopens";
import { getRegisterSuggestions, getSiteSettings, getStay, guestsStillIn, hadOtherRooms, listRooms, listSiblingStays, listUsualCharges, nextArrivalInRoom } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { hasWaitlist } from "@/server/dal/waitlist";
import { uuidParam } from "@/server/validation";
import { TapForm } from "@/components/galmee/tap-form";

export default async function StayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidParam.safeParse(id).success) notFound();
  const [stay, { profile, tenant }, t, tCard, tTogether, locale] = await Promise.all([
    getStay(id),
    getSession(),
    getTranslations("stay"),
    getTranslations("regCard"),
    getTranslations("together"),
    getLocale() as Promise<Locale>,
  ]);
  if (!stay) notFound();

  const birr = (n: number) => formatBirr(n, locale);
  const today = addisToday();
  const day = (iso: string) => formatEthiopianDate(iso, locale, { withEra: false });
  const canManage = profile.role !== "staff";
  const { totals } = stay;
  const canCheckIn = stay.status === "reserved" && stay.checkIn <= today;
  const house = stay.status === "in_house" ? await getHouse() : null;
  const stillIn = canCheckIn ? (await guestsStillIn([stay.roomId])).get(stay.roomId) : undefined;
  const usual = stay.status === "in_house" ? await listUsualCharges() : [];
  const [deposit, depositSettings, site] = stay.status === "reserved" ? await Promise.all([getStayDeposit(id), getDepositSettings(), getSiteSettings()]) : [null, null, null];
  const open = stay.status === "reserved" || stay.status === "in_house";
  const rooms = await listRooms();
  const canSetPeople = open && (await hasWaitlist());
  const changes = await listStayChanges(id, rooms);
  const longer = stay.status === "in_house" ? oneMoreNight(stay.checkOut, today, await nextArrivalInRoom(stay)) : null;
  const reopens = await listStayReopens(id);
  // Only on the day of the check-out; later the nights cannot be told apart any more. The database checks the same.
  const canReopen = canManage && stay.status === "checked_out" && stay.checkedOutAt !== null && addisToday(new Date(stay.checkedOutAt)) === today;
  const siblings = open ? await listSiblingStays(stay) : [];
  // Paid ahead and not taken back. Once the reservation is cancelled the database takes no payment back any more.
  const kept = stay.payments.filter((p) => !p.undone).reduce((n, p) => n + Math.round(p.amount * 100), 0) / 100;
  const all = [{ id: stay.id, roomNumber: stay.roomNumber, checkIn: stay.checkIn, checkOut: stay.checkOut, status: stay.status, balance: totals.balance }, ...siblings];
  const arriving = roomsArriving(all, today);
  const { ready, unsettled } = roomsLeaving(all);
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
          {open ? (
            <details className="rounded-md border bg-card">
              <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{t("togetherTitle")}</summary>
              <div className="border-t p-4">
                <PayTogether rooms={[{ id: stay.id, balance: totals.balance }, ...siblings.map((s) => ({ id: s.id, balance: s.balance }))]} />
              </div>
            </details>
          ) : null}
          {arriving.length > 1 ? (
            <Link href={`/stays/${stay.id}/arrive`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-12 bg-card whitespace-normal")}>
              {tTogether("arriveLink", { count: arriving.length })}
            </Link>
          ) : null}
          {ready.length + unsettled.length > 1 ? (
            <details className="rounded-md border bg-card">
              <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{tTogether("leaveTitle")}</summary>
              <div className="grid gap-3 border-t p-4">
                {unsettled.length > 0 ? <p className="text-sm">{tTogether("unsettled", { rooms: unsettled.map((r) => r.roomNumber).join(", ") })}</p> : null}
                {ready.length > 0 ? <LeaveTogether key={ready.map((r) => r.id).join()} stay={stay.id} ready={ready.map(({ id, roomNumber }) => ({ id, roomNumber }))} due={dueToLeave(ready, today)} /> : null}
              </div>
            </details>
          ) : null}
        </section>
      ) : null}
      {siblings.length > 0 || (stay.status === "checked_out" && (await hadOtherRooms(stay))) ? (
        <Link href={`/stays/${stay.id}/together`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-12 bg-card whitespace-normal")}>
          {t("groupBill")}
        </Link>
      ) : null}
      {open ? (
        <Link href={`/stays/new?with=${stay.id}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-12 bg-card whitespace-normal")}>
          {t("anotherRoom")}
        </Link>
      ) : null}
      {open ? (
        <Link href={`/proforma?stay=${stay.id}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-12 bg-card whitespace-normal")}>
          {proformaStrings(locale).title}
        </Link>
      ) : null}

      {longer ? (
        <section className="grid gap-2 rounded-md border bg-card p-3" aria-labelledby="longer">
          <h2 id="longer" className="font-semibold">{t("longerTitle")}</h2>
          {longer.possible ? (
            <>
              <p className="text-sm text-muted-foreground">{longer.freeUntil ? t("longerFreeUntil", { date: day(longer.freeUntil) }) : t("longerFree")}</p>
              <ActionForm
                key={stay.checkOut}
                action={changeStayAction}
                variant="outline"
                submitLabel={t("longerAdd", { count: longer.nights, date: day(longer.until), amount: birr((Math.round(stay.nightlyRate * 100) * longer.nights) / 100) })}
              >
                <input type="hidden" name="stay" value={stay.id} />
                <input type="hidden" name="checkOut" value={longer.until} />
                <input type="hidden" name="room" value={stay.roomId} />
              </ActionForm>
            </>
          ) : (
            <>
              <p className="text-sm">{t("longerTaken", { date: day(longer.takenFrom) })}</p>
              <Link href={`/rooms/free?checkIn=${stay.checkOut > today ? stay.checkOut : today}&checkOut=${addDays(stay.checkOut > today ? stay.checkOut : today, 1)}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-12 whitespace-normal")}>
                {t("longerOther")}
              </Link>
            </>
          )}
        </section>
      ) : null}

      {open ? (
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
            {canSetPeople ? (
              <div className="mt-4 border-t pt-4">
                <ActionForm key={`${stay.adults}|${stay.children}`} action={setPeopleAction} submitLabel={tTogether("peopleSave")} doneLabel={tTogether("peopleSaved")} variant="outline">
                  <input type="hidden" name="stay" value={stay.id} />
                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-2">
                      <Label htmlFor="peopleAdults">{t("adults")}</Label>
                      <Input id="peopleAdults" name="adults" type="number" inputMode="numeric" min={1} max={20} defaultValue={stay.adults} required className="num" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="peopleChildren">{t("children")}</Label>
                      <Input id="peopleChildren" name="children" type="number" inputMode="numeric" min={0} max={20} defaultValue={stay.children} required className="num" />
                    </div>
                  </div>
                </ActionForm>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}

      {canReopen ? <ReopenStay stay={stay.id} /> : null}

      {changes.length > 0 || reopens.length > 0 ? (
        <section className="grid gap-2" aria-labelledby="changes">
          <h2 id="changes" className="text-lg font-semibold">{t("changesTitle")}</h2>
          <ul className="divide-y rounded-md border bg-card text-sm">
            {reopens.map((r) => (
              <li key={r.id} className="grid gap-0.5 p-3">
                <span className="break-words">{t("reopened", { reason: r.reason })}</span>
                {r.balance > 0 ? <span>{t("reopenedDebt", { amount: birr(r.balance) })}</span> : null}
                <span className="text-muted-foreground">{[r.by, `${day(r.at)} ${formatClock(r.at)}`].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
            {changes.map((c) => (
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

      {stay.status === "reserved" ? (
        <BookingText
          hotel={tenant.name}
          site={site}
          stay={{ ...stay, nights: totals.nights, roomTotal: totals.room }}
          otherRooms={siblings.filter((s) => s.status === "reserved").length}
          deposit={deposit}
          settings={depositSettings}
        />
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

      {house ? <WelcomeText hotel={tenant.name} house={house} stay={stay} /> : null}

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

      {canCheckIn && stillIn ? (
        <section className="grid gap-2 rounded-md border border-warn/40 bg-warn/10 p-3 md:max-w-md" aria-labelledby="still-in">
          <h2 id="still-in" className="font-semibold">{t("stillIn", { guest: stillIn.guest, room: stay.roomNumber, date: day(stillIn.checkOut) })}</h2>
          <p className="text-sm">{t("stillInHint", { change: t("changeTitle") })}</p>
          <Link href={`/stays/${stillIn.stay}`} prefetch={false} className="inline-flex min-h-11 w-fit items-center font-semibold text-primary underline underline-offset-4">
            {t("stillInOpen")}
          </Link>
        </section>
      ) : null}

      {canCheckIn && !stillIn && suggestions ? (
        <section className="grid gap-2" aria-labelledby="checkin">
          <h2 id="checkin" className="text-lg font-semibold">{t("checkInTitle")}</h2>
          {stay.checkIn < today ? (
            <p className="rounded-md border border-warn/40 bg-warn/10 p-3 text-sm">{t("lateIn", { date: day(stay.checkIn), change: t("changeTitle") })}</p>
          ) : null}
          <CheckInForm submitLabel={t("checkInAction")}>
            <input type="hidden" name="stay" value={stay.id} />
            <RegisterFields nationality={stay.nationality} suggestions={suggestions} />
            <IdPhotoField tenant={tenant.id} stay={stay.id} />
          </CheckInForm>
        </section>
      ) : null}

      {stay.status === "in_house" ? (
        <section className="grid gap-2" aria-labelledby="checkout">
          <h2 id="checkout" className="text-lg font-semibold">{t("checkOutTitle")}</h2>
          <ActionForm action={checkOutAction} submitLabel={t("checkOutAction")}>
            <input type="hidden" name="stay" value={stay.id} />
            <PayFields key={totals.balance} id="checkout" label={t("amountNow")} owed={totals.balance} start={String(Math.max(totals.balance, 0))} />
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
            <PayFields id="pay" label={t("amount")} owed={totals.balance} />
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
            <ChargeFields usual={usual} />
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
                    <TapForm action={reverseChargeAction.bind(null, stay.id, c.id)}>
                      <Button type="submit" variant="ghost" size="sm" className="h-12 text-destructive">
                        {t("reverse")}
                      </Button>
                    </TapForm>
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
          {kept > 0 ? <p className="rounded-md border border-warn/40 bg-warn/10 p-3 text-sm">{t("cancelPaid", { amount: birr(kept), title: t("paymentsTitle") })}</p> : null}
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
