"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, MessageSquare, PackageOpen, Plus } from "lucide-react";
import { addLostItemAction, closeLostItemAction, notifyLostItemAction } from "@/actions/lost-found";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isLocale, defaultLocale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { canDispose, daysHeld } from "@/lib/lost-found";
import type { LostItemDTO, StayChoiceDTO } from "@/server/dal/lost-found";
import { steadily } from "@/lib/galmee/steady";

export function LostItemForm({ stays }: { stays: StayChoiceDTO[] }) {
  const t = useTranslations("lostFound");
  const [description, setDescription] = useState("");
  const [place, setPlace] = useState("");
  const [stayId, setStayId] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3 rounded-md border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(steadily(async () => {
          const r = await addLostItemAction({ stayId: stayId || null, place, description });
          if (r.ok) {
            setDescription("");
            setPlace("");
            setStayId("");
            setMsg({ ok: true, text: t("added") });
          } else setMsg({ ok: false, text: t(`error.${r.code}` as "error.generic") });
        }));
      }}
    >
      <h2 className="font-semibold">{t("addTitle")}</h2>
      <div className="grid gap-1.5">
        <Label htmlFor="lf-what">{t("what")}</Label>
        <Input id="lf-what" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} required minLength={2} className="h-11" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="lf-where">{t("where")}</Label>
        <Input id="lf-where" value={place} onChange={(e) => setPlace(e.target.value)} maxLength={60} className="h-11" placeholder={t("wherePlaceholder")} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="lf-stay">{t("whose")}</Label>
        <select id="lf-stay" value={stayId} onChange={(e) => setStayId(e.target.value)} className="h-11 rounded-md border bg-background px-3">
          <option value="">{t("unknownGuest")}</option>
          {stays.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      {msg ? (
        <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-sm font-semibold text-money-in" : "text-sm font-semibold text-urgent"}>
          {msg.text}
        </p>
      ) : null}
      <Button type="submit" className="h-12" disabled={pending}>
        <Plus className="size-4" aria-hidden />
        {t("add")}
      </Button>
    </form>
  );
}

export function LostItemRow({ item, today, role }: { item: LostItemDTO; today: string; role: string }) {
  const t = useTranslations("lostFound");
  const raw = useLocale();
  const locale = isLocale(raw) ? raw : defaultLocale;
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fail = (code: string) => setError(t(`error.${code}` as "error.generic"));
  const held = item.status === "held";

  return (
    <li className="grid gap-2 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold break-words">{item.description}</span>
        <span className="text-xs text-muted-foreground">{formatEthiopianDate(item.foundOn, locale)}</span>
      </div>
      <p className="text-sm text-muted-foreground">
        {[item.place, item.stay ? t("guestRoom", { guest: item.stay.guest, room: item.stay.room ?? "?" }) : t("unknownGuest")].filter(Boolean).join(" · ")}
      </p>
      {held ? (
        <p className="text-sm font-semibold text-warn">
          {t("heldFor", { count: daysHeld(item.foundOn, today) })}
          {item.notifiedAt ? ` · ${t("told")}` : ""}
        </p>
      ) : (
        <p className="text-sm">
          {t(item.status === "returned" ? "returned" : "disposed")}
          {item.closeNote ? ` · ${item.closeNote}` : ""}
        </p>
      )}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-urgent">
          {error}
        </p>
      ) : notice ? (
        <p role="status" className="text-sm font-semibold text-money-in">
          {notice}
        </p>
      ) : null}
      {held ? (
        <div className="flex flex-wrap gap-2">
          {item.stay?.hasContact && !item.notifiedAt ? (
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={pending}
              onClick={() =>
                start(steadily(async () => {
                  const r = await notifyLostItemAction(item.id);
                  if (r.ok) setNotice(r.channel === "sms" ? t("queuedSms") : t("queuedTelegram"));
                  else fail(r.code);
                }))
              }
            >
              <MessageSquare className="size-4" aria-hidden />
              {t("tellGuest")}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={pending}
            onClick={() => {
              const note = window.prompt(t("returnedPrompt")) ?? null;
              if (note === null) return;
              start(steadily(async () => {
                const r = await closeLostItemAction({ id: item.id, outcome: "returned", note });
                if (!r.ok) fail(r.code);
              }));
            }}
          >
            <Check className="size-4" aria-hidden />
            {t("markReturned")}
          </Button>
          {canDispose(item.foundOn, today, role) ? (
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              disabled={pending}
              onClick={() => {
                const note = window.prompt(t("disposedPrompt")) ?? null;
                if (note === null) return;
                start(steadily(async () => {
                  const r = await closeLostItemAction({ id: item.id, outcome: "disposed", note });
                  if (!r.ok) fail(r.code);
                }));
              }}
            >
              <PackageOpen className="size-4" aria-hidden />
              {t("markDisposed")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
