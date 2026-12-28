import Link from "next/link";
import { redirect } from "next/navigation";
import { Send, Tags, Users } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { saveDepositSettingsAction, saveKitchenTelegramAction } from "@/actions/deposits";
import { addRoomTypeAction, editRoomAction, editRoomTypeAction, saveSiteAction, setRateAction, setRoomServiceAction } from "@/actions/settings";
import { saveHouseAction } from "@/actions/house";
import { ActionForm } from "@/components/hotel/action-form";
import { selectClass } from "@/components/hotel/fields";
import { RoomAddForm } from "@/components/hotel/room-add-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import { houseIsEmpty } from "@/lib/house";
import { getHouse } from "@/server/dal/house";
import { getDepositSettings } from "@/server/dal/deposits";
import { getSiteSettings, listRoomSettings, listRoomTypes } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { TapForm } from "@/components/galmee/tap-form";

export default async function SettingsPage() {
  const { profile, tenant } = await getSession();
  if (profile.role === "staff") redirect("/");
  const [types, rooms, site, deposits, house, tHouse, t, tDeposit, tErrors, locale] = await Promise.all([
    listRoomTypes(),
    listRoomSettings(),
    getSiteSettings(),
    getDepositSettings(),
    getHouse(),
    getTranslations("house"),
    getTranslations("settings"),
    getTranslations("deposit"),
    getTranslations("errors"),
    getLocale() as Promise<Locale>,
  ]);
  const tTelegram = await getTranslations("telegram");
  return (
    <div className="grid max-w-xl gap-6">
      <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
      <Link
        href="/staff"
        className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border bg-card px-4 py-3 font-semibold"
      >
        <Users aria-hidden className="size-5" />
        {t("staffLink")}
      </Link>
      <Link href="/telegram" prefetch={false} className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border bg-card px-4 py-3 font-semibold">
        <Send aria-hidden className="size-5" />
        {tTelegram("link")}
      </Link>
      <Link
        href="/settings/rates"
        className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border bg-card px-4 py-3 font-semibold"
      >
        <Tags aria-hidden className="size-5" />
        {t("ratesLink")}
      </Link>

      <section className="grid gap-3" aria-labelledby="types">
        <h2 id="types" className="text-lg font-semibold">{t("roomTypes")}</h2>
        {types.length === 0 ? <p className="text-muted-foreground">{t("noTypes")}</p> : null}
        <ul className="grid gap-2">
          {types.map((type) => (
            <li key={type.id} className="grid gap-2 rounded-md border bg-card p-3">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{type.name}</span>
                <span className="num text-sm text-muted-foreground">
                  {type.rate != null ? formatBirr(type.rate, locale) : t("noRate")}
                </span>
              </div>
              <ActionForm action={setRateAction} submitLabel={t("saveRate")} doneLabel={t("rateSaved")} variant="outline">
                <input type="hidden" name="roomType" value={type.id} />
                <div className="grid gap-2">
                  <Label htmlFor={`rate-${type.id}`}>{t("nightlyRate")}</Label>
                  <Input id={`rate-${type.id}`} name="rate" inputMode="decimal" defaultValue={type.rate ?? ""} required />
                </div>
              </ActionForm>
              <details>
                <summary className="flex min-h-12 w-fit cursor-pointer items-center text-sm font-semibold text-primary underline underline-offset-4">{t("changeType")}</summary>
                <ActionForm key={`${type.name}|${type.capacity}|${type.description}`} action={editRoomTypeAction} submitLabel={t("saveChange")} doneLabel={t("changed")} variant="outline">
                  <input type="hidden" name="roomType" value={type.id} />
                  <div className="grid gap-2">
                    <Label htmlFor={`name-${type.id}`}>{t("typeName")}</Label>
                    <Input id={`name-${type.id}`} name="name" defaultValue={type.name} autoComplete="off" required maxLength={80} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`sleeps-${type.id}`}>{t("capacity")}</Label>
                    <Input id={`sleeps-${type.id}`} name="capacity" type="number" inputMode="numeric" min={1} max={20} defaultValue={type.capacity} required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`about-${type.id}`}>{t("typeAbout")}</Label>
                    <textarea id={`about-${type.id}`} name="description" defaultValue={type.description ?? ""} maxLength={400} rows={3} className="w-full rounded-md border border-input bg-card p-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
                  </div>
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="font-semibold">{t("addType")}</h3>
        <ActionForm action={addRoomTypeAction} submitLabel={t("addTypeAction")}>
          <div className="grid gap-2">
            <Label htmlFor="typeName">{t("typeName")}</Label>
            <Input id="typeName" name="name" autoComplete="off" required maxLength={80} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="capacity">{t("capacity")}</Label>
              <Input id="capacity" name="capacity" type="number" inputMode="numeric" min={1} max={20} defaultValue={2} required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="newRate">{t("nightlyRate")}</Label>
              <Input id="newRate" name="rate" inputMode="decimal" required />
            </div>
          </div>
        </ActionForm>
      </section>

      <section className="grid gap-3" aria-labelledby="rooms">
        <h2 id="rooms" className="text-lg font-semibold">{t("rooms")}</h2>
        {types.length === 0 ? (
          <p className="text-muted-foreground">{t("addTypeFirst")}</p>
        ) : (
          <RoomAddForm types={types.map(({ id, name }) => ({ id, name }))} taken={rooms.map((r) => r.number)} />
        )}
        {rooms.length > 0 ? (
          <ul className="divide-y rounded-md border bg-card">
            {rooms.map((room) => (
              <li key={room.id}>
                <details>
                  <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-x-2 px-3 py-2">
                    <span className="num font-semibold">{room.number}</span>
                    <span className="text-sm text-muted-foreground">{[room.typeName, room.floor].filter(Boolean).join(" · ")}</span>
                    {room.inService ? null : <span className="text-sm text-destructive">{t("outOfService")}</span>}
                    <span className="ml-auto text-sm font-semibold text-primary underline underline-offset-4">{t("change")}</span>
                  </summary>
                  <div className="grid gap-3 border-t p-3">
                    <ActionForm key={`${room.number}|${room.floor}|${room.typeId}`} action={editRoomAction} submitLabel={t("saveChange")} doneLabel={t("changed")} variant="outline">
                      <input type="hidden" name="room" value={room.id} />
                      <div className="grid grid-cols-2 gap-3">
                        <div className="grid gap-2">
                          <Label htmlFor={`number-${room.id}`}>{t("roomNumber")}</Label>
                          <Input id={`number-${room.id}`} name="number" defaultValue={room.number} autoComplete="off" required maxLength={12} className="num" />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor={`floor-${room.id}`}>{t("floor")}</Label>
                          <Input id={`floor-${room.id}`} name="floor" defaultValue={room.floor ?? ""} autoComplete="off" maxLength={20} />
                        </div>
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor={`type-${room.id}`}>{t("roomType")}</Label>
                        <select id={`type-${room.id}`} name="roomType" defaultValue={room.typeId} className={selectClass}>
                          {types.map((type) => (
                            <option key={type.id} value={type.id}>
                              {type.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </ActionForm>
                    <TapForm action={setRoomServiceAction.bind(null, room.id, !room.inService)}>
                      <Button type="submit" variant="ghost" className="h-auto min-h-12 px-0 underline underline-offset-4">
                        {room.inService ? t("takeOut") : t("putBack")}
                      </Button>
                    </TapForm>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="grid gap-3" aria-labelledby="website">
        <h2 id="website" className="text-lg font-semibold">{t("website")}</h2>
        <p className="text-sm text-muted-foreground">{t("websiteIntro")}</p>
        {site?.published ? (
          <a href={`/h/${site.slug}`} className="num w-fit text-primary underline underline-offset-4">
            /h/{site.slug}
          </a>
        ) : null}
        <ActionForm action={saveSiteAction} submitLabel={t("saveWebsite")} doneLabel={t("websiteSaved")}>
          <div className="grid gap-2">
            <Label htmlFor="displayName">{t("hotelName")}</Label>
            <Input id="displayName" name="displayName" defaultValue={site?.displayName ?? tenant.name} autoComplete="off" required maxLength={120} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="slug">{t("slug")}</Label>
            <Input id="slug" name="slug" defaultValue={site?.slug} autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={40} aria-describedby="slug-hint" />
            <p id="slug-hint" className="text-sm text-muted-foreground">{t("slugHint")}</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="headline">{t("headline")}</Label>
            <Input id="headline" name="headline" defaultValue={site?.headline ?? ""} autoComplete="off" maxLength={160} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="about">{t("about")}</Label>
            <textarea id="about" name="about" defaultValue={site?.about ?? ""} rows={4} maxLength={1200} className="w-full rounded-md border border-input bg-card p-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="address">{t("address")}</Label>
            <Input id="address" name="address" defaultValue={site?.address ?? ""} autoComplete="off" maxLength={240} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="sitePhone">{t("phone")}</Label>
            <Input id="sitePhone" name="phone" type="tel" inputMode="tel" defaultValue={site?.phone ?? ""} autoComplete="off" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="receptionTelegram">{t("telegram")}</Label>
            <Input id="receptionTelegram" name="receptionTelegram" inputMode="numeric" defaultValue={site?.receptionTelegram ?? ""} autoComplete="off" maxLength={21} aria-describedby="telegram-hint" />
            <p id="telegram-hint" className="text-sm text-muted-foreground">{t("telegramHint")}</p>
          </div>
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" name="published" defaultChecked={site?.published ?? false} className="size-5 accent-[var(--night)]" />
            <span>{t("published")}</span>
          </label>
        </ActionForm>
      </section>

      <section id="deposits" className="grid scroll-mt-20 gap-3" aria-labelledby="deposits-title">
        <h2 id="deposits-title" className="text-lg font-semibold">{tDeposit("settingsTitle")}</h2>
        <p className="text-sm text-muted-foreground">{tDeposit("settingsIntro")}</p>
        {deposits.hasSite ? (
          <ActionForm action={saveDepositSettingsAction} submitLabel={tDeposit("settingsSave")} doneLabel={tDeposit("settingsSaved")}>
            <div className="grid gap-2">
              <Label htmlFor="telebirrNumber">{tDeposit("telebirrNumber")}</Label>
              <Input id="telebirrNumber" name="telebirrNumber" type="tel" inputMode="tel" defaultValue={deposits.telebirrNumber ?? ""} autoComplete="off" placeholder="09…" className="num" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="telebirrName">{tDeposit("telebirrName")}</Label>
              <Input id="telebirrName" name="telebirrName" defaultValue={deposits.telebirrName ?? ""} autoComplete="off" maxLength={60} aria-describedby="telebirr-name-hint" />
              <p id="telebirr-name-hint" className="text-sm text-muted-foreground">{tDeposit("telebirrNameHint")}</p>
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="grid gap-2">
                <Label htmlFor="depositAmount">{tDeposit("settingsAmount")}</Label>
                <Input id="depositAmount" name="amount" inputMode="decimal" defaultValue={deposits.amount ?? ""} autoComplete="off" className="num" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="depositHours">{tDeposit("settingsHours")}</Label>
                <Input id="depositHours" name="hours" type="number" inputMode="numeric" min={1} max={168} defaultValue={deposits.hours} required className="num" />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">{tDeposit("settingsHint")}</p>
          </ActionForm>
        ) : (
          <p className="text-sm">{tErrors("site_first")}</p>
        )}
      </section>

      <section id="house" className="grid scroll-mt-20 gap-3" aria-labelledby="house-title">
        <h2 id="house-title" className="text-lg font-semibold">{tHouse("title")}</h2>
        <p className="text-sm text-muted-foreground">{tHouse("intro")}</p>
        <ActionForm action={saveHouseAction} submitLabel={tHouse("save")} doneLabel={tHouse("saved")}>
          {(
            [
              ["wifiName", house.wifiName, 32],
              ["wifiPassword", house.wifiPassword, 63],
              ["breakfast", house.breakfast, 80],
              ["leaveBy", house.leaveBy, 40],
            ] as const
          ).map(([name, value, max]) => (
            <div key={name} className="grid gap-2">
              <Label htmlFor={name}>{tHouse(name)}</Label>
              <Input id={name} name={name} defaultValue={value ?? ""} maxLength={max} autoComplete="off" autoCapitalize="none" spellCheck={false} />
            </div>
          ))}
          <div className="grid gap-2">
            <Label htmlFor="houseNotes">{tHouse("notes")}</Label>
            <textarea id="houseNotes" name="notes" defaultValue={house.notes ?? ""} maxLength={400} rows={3} className="w-full rounded-md border border-input bg-card p-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
          </div>
        </ActionForm>
        {houseIsEmpty(house) ? null : (
          <Link href="/settings/room-card" className="inline-flex min-h-12 items-center text-primary underline underline-offset-4">
            {tHouse("card")}
          </Link>
        )}
      </section>

      <section className="grid gap-3" aria-labelledby="kitchen">
        <h2 id="kitchen" className="text-lg font-semibold">{t("kitchen")}</h2>
        <p className="text-sm text-muted-foreground">{t("kitchenIntro")}</p>
        {deposits.hasSite ? (
          <ActionForm action={saveKitchenTelegramAction} submitLabel={t("kitchenSave")} doneLabel={t("kitchenSaved")}>
            <div className="grid gap-2">
              <Label htmlFor="kitchenTelegram">{t("kitchenTelegram")}</Label>
              <Input id="kitchenTelegram" name="kitchenTelegram" inputMode="numeric" defaultValue={deposits.kitchenTelegram ?? ""} autoComplete="off" maxLength={21} className="num" />
            </div>
          </ActionForm>
        ) : (
          <p className="text-sm">{tErrors("site_first")}</p>
        )}
      </section>
    </div>
  );
}
