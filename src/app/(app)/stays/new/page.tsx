import { getLocale, getTranslations } from "next-intl/server";
import { randomUUID } from "node:crypto";
import { createStayAction } from "@/actions/stays";
import { ActionForm } from "@/components/hotel/action-form";
import { DateField, SelectField } from "@/components/hotel/fields";
import { StayRatePreview } from "@/components/hotel/stay-rate-preview";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import { daysBetween } from "@/lib/ethiopian-date";
import { addDays, addisToday, firstFreeRoom } from "@/lib/room-board";
import { extraRateOptions } from "@/lib/rate-plans";
import { getRequest, getStay, listBoardStays, listRatePlans, listRoomRates, listRooms } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { dayParam, uuidParam } from "@/server/validation";

export default async function NewStayPage({ searchParams }: { searchParams: Promise<{ room?: string; in?: string; request?: string; with?: string }> }) {
  const params = await searchParams;
  const today = addisToday();
  const request = uuidParam.safeParse(params.request).success ? await getRequest(params.request!) : null;
  // One more room for a guest who already has one: same name, same days.
  const companion = !request && uuidParam.safeParse(params.with).success ? await getStay(params.with!) : null;
  const checkIn = request?.checkIn ?? (companion ? (companion.checkIn > today ? companion.checkIn : today) : null) ?? (dayParam.safeParse(params.in).success && params.in! >= today ? params.in! : today);
  const checkOut = request?.checkOut ?? (companion && companion.checkOut > checkIn ? companion.checkOut : addDays(checkIn, 1));
  const [{ profile }, rooms, rates, ratePlans, t, locale] = await Promise.all([
    getSession(),
    listRooms(),
    listRoomRates(),
    listRatePlans(),
    getTranslations("stay"),
    getLocale() as Promise<Locale>,
  ]);
  const rateByRoom = new Map(rates.map((r) => [r.roomId, r.rate]));
  let preferred = uuidParam.safeParse(params.room).success ? params.room : undefined;
  if (request || companion) {
    const stays = await listBoardStays(checkIn, Math.min(daysBetween(checkOut, checkIn), 60), today);
    preferred = firstFreeRoom(rooms, stays, (request ? request.roomTypeName : companion?.roomTypeName) ?? undefined, checkIn, checkOut)?.id;
  }
  const canOverride = profile.role !== "staff";
  const options = rooms
    .filter((r) => r.inService)
    .map((r) => {
      const rate = rateByRoom.get(r.id);
      return { value: r.id, label: `${r.number} · ${r.typeName}${rate != null ? ` · ${formatBirr(rate, locale)}` : ""}` };
    });

  const extraRates = extraRateOptions(ratePlans, (n) => formatBirr(n, locale));

  return (
    <div className="grid max-w-md gap-4">
      <h1 className="text-[1.5625rem] leading-tight font-bold">{t(companion ? "anotherRoom" : "newTitle")}</h1>
      <ActionForm action={createStayAction} submitLabel={t("save")}>
        <input type="hidden" name="clientRef" value={randomUUID()} />
        <input type="hidden" name="request" value={request?.id ?? ""} />
        <input type="hidden" name="customer" value={companion?.customerId ?? ""} />
        <SelectField name="room" label={t("room")} defaultValue={preferred} options={options} />
        {companion ? (
          <>
            <input type="hidden" name="guestName" value={companion.guestName} />
            <input type="hidden" name="guestPhone" value="" />
            <p className="grid gap-0.5 rounded-md border bg-card p-3">
              <span className="font-semibold break-words">{companion.guestName}</span>
              <span className="text-sm text-muted-foreground">{t("anotherRoomHint", { number: companion.roomNumber })}</span>
            </p>
          </>
        ) : (
          <>
            <div className="grid gap-2">
              <Label htmlFor="guestName">{t("guestName")}</Label>
              <Input id="guestName" name="guestName" defaultValue={request?.guestName} autoComplete="off" required minLength={2} maxLength={120} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="guestPhone">{t("guestPhone")}</Label>
              <Input id="guestPhone" name="guestPhone" type="tel" inputMode="tel" defaultValue={request?.phone} autoComplete="off" />
            </div>
          </>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <DateField name="checkIn" label={t("checkIn")} defaultValue={checkIn} min={today} />
          <DateField name="checkOut" label={t("checkOut")} defaultValue={checkOut} min={today} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="adults">{t("adults")}</Label>
            <Input id="adults" name="adults" type="number" inputMode="numeric" min={1} max={20} defaultValue={request?.adults ?? 1} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="children">{t("children")}</Label>
            <Input id="children" name="children" type="number" inputMode="numeric" min={0} max={20} defaultValue={0} required />
          </div>
        </div>
        <SelectField
          name="source"
          label={t("source")}
          defaultValue={request ? "website" : (companion?.source ?? "walk_in")}
          options={(["walk_in", "phone", "website", "other"] as const).map((s) => ({ value: s, label: t(`sources.${s}`) }))}
        />
        {extraRates.length > 0 ? (
          <SelectField
            name="ratePlan"
            label={t("ratePlan")}
            defaultValue=""
            options={[{ value: "", label: t("usualRate") }, ...extraRates]}
          />
        ) : null}
        {canOverride ? (
          <div className="grid gap-2">
            <Label htmlFor="nightlyRate">{t("rateOverride")}</Label>
            <Input id="nightlyRate" name="nightlyRate" inputMode="decimal" />
          </div>
        ) : (
          <input type="hidden" name="nightlyRate" value="" />
        )}
        <StayRatePreview rooms={rates.map((r) => ({ roomId: r.roomId, typeId: r.typeId }))} groups={ratePlans} />
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" name="checkInNow" className="size-5 accent-[var(--night)]" />
          <span>{t("checkInNow")}</span>
        </label>
      </ActionForm>
    </div>
  );
}
