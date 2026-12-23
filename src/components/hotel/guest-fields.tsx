"use client";

import { useEffect, useRef, useState } from "react";
import { UserCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { findGuestsAction, type GuestHit } from "@/actions/find-guests";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";

/**
 * Name and phone of the guest. While typing, guests who were here before are offered: one tap puts the stay on their own
 * page instead of making a second one, and says at once when they still owe. Without a network it is two plain fields.
 */
export function GuestFields({ label, hint, name = "", phone = "" }: { label: string; hint?: string; name?: string; phone?: string }) {
  const t = useTranslations("guestPick");
  const tStay = useTranslations("stay");
  const locale = useLocale() as Locale;
  const [typed, setTyped] = useState({ name, phone });
  const [picked, setPicked] = useState<GuestHit | null>(null);
  const [found, setFound] = useState<{ for: string; hits: GuestHit[] }>({ for: "", hits: [] });
  const last = useRef("");

  // Digits of the phone find better than a name that three people have.
  const digits = typed.phone.replace(/\D/g, "");
  const query = picked ? "" : digits.length >= 6 ? digits : typed.name.trim();
  useEffect(() => {
    last.current = query;
    if (query.length < 3) return;
    const timer = setTimeout(async () => {
      if (!navigator.onLine) return;
      const hits = await findGuestsAction(query).catch(() => []);
      if (last.current === query) setFound({ for: query, hits });
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  const hits = found.for === query && query.length >= 3 ? found.hits : [];
  const change = (next: Partial<typeof typed>) => {
    setTyped((v) => ({ ...v, ...next }));
    setPicked(null);
  };
  const facts = (g: GuestHit) => [g.phone, g.lastStay ? t("lastHere", { date: formatEthiopianDate(g.lastStay, locale, { withEra: false }) }) : null].filter(Boolean).join(" · ");

  return (
    <div className="grid gap-3">
      <input type="hidden" name="customer" value={picked?.id ?? ""} />
      <div className="grid gap-2">
        <Label htmlFor="guestName">{label}</Label>
        <Input id="guestName" name="guestName" value={typed.name} onChange={(e) => change({ name: e.target.value })} autoComplete="off" required minLength={2} maxLength={120} aria-describedby={hint ? "guestNameHint" : undefined} />
        {hint ? (
          <p id="guestNameHint" className="text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="guestPhone">{tStay("guestPhone")}</Label>
        <Input id="guestPhone" name="guestPhone" type="tel" inputMode="tel" value={typed.phone} onChange={(e) => change({ phone: e.target.value })} autoComplete="off" />
      </div>
      <div aria-live="polite" className="empty:hidden">
        {picked ? (
          <div className="grid gap-1 rounded-md border bg-card p-3">
            <p className="flex items-center gap-2 font-semibold">
              <UserCheck className="size-5 shrink-0" aria-hidden />
              {t("known")}
            </p>
            <p className="num text-sm text-muted-foreground">{facts(picked)}</p>
            {picked.balance > 0 ? <p className="num text-sm font-semibold text-destructive">{t("owes", { amount: formatBirr(picked.balance, locale) })}</p> : null}
            <Button type="button" variant="ghost" className="h-auto min-h-11 justify-self-start px-0 whitespace-normal underline underline-offset-4" onClick={() => setPicked(null)}>
              {t("other")}
            </Button>
          </div>
        ) : hits.length > 0 ? (
          <div className="grid gap-1">
            <p className="text-sm font-semibold" id="guest-hits">
              {t("before")}
            </p>
            <ul aria-labelledby="guest-hits" className="divide-y rounded-md border bg-card">
              {hits.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className="grid min-h-14 w-full content-center gap-0.5 px-3 py-2 text-left hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    onClick={() => {
                      setPicked(g);
                      setTyped({ name: g.name, phone: g.phone ?? typed.phone });
                    }}
                  >
                    <span className="font-semibold break-words">{g.name}</span>
                    <span className="num text-sm text-muted-foreground">{facts(g)}</span>
                    {g.balance > 0 ? <span className="num text-sm font-semibold text-destructive">{t("owes", { amount: formatBirr(g.balance, locale) })}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
