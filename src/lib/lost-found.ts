/**
 * Lost and found: the message a guest gets when something of theirs is found, and the server refusals
 * mapped to screen messages. The message is composed on the server from the stored item.
 */
import type { Locale } from "@/i18n/config";

export type LostFoundErrorCode =
  | "already_sent"
  | "no_guest"
  | "no_contact"
  | "closed"
  | "too_soon"
  | "not_permitted"
  | "not_found"
  | "bad_input"
  | "unavailable"
  | "generic";

/** Owners and managers may give away or throw out an item held this many days. */
export const DISPOSE_AFTER_DAYS = 30;
export const MESSAGE_MAX = 400;

const TEXT: Record<Locale, (hotel: string, item: string) => string> = {
  en: (hotel, item) => `${hotel}: we found something you left with us: ${item}. We are keeping it safe for you. Reply or call us to arrange collection.`,
  am: (hotel, item) => `${hotel}፦ እኛ ጋር የረሱትን ዕቃ አግኝተናል፦ ${item}። በጥንቃቄ እየጠበቅንልዎ ነው። ለመውሰድ ይመልሱልን ወይም ይደውሉልን።`,
  om: (hotel, item) => `${hotel}: wanta nu bira irraanfattan argineerra: ${item}. Isiniif eegaa jirra. Fudhachuuf deebii nuuf kennaa ykn nu bilbilaa.`,
};

export function lostFoundMessage(lang: Locale, hotel: string, item: string): string {
  const text = TEXT[lang](hotel.trim().slice(0, 80), item.trim());
  return text.length > MESSAGE_MAX ? text.slice(0, MESSAGE_MAX) : text;
}

export function lostFoundError(message: string | null | undefined, code?: string | null): LostFoundErrorCode {
  const m = message ?? "";
  for (const k of ["already_sent", "no_guest", "no_contact", "too_soon", "not_permitted", "bad_input"] as const) {
    if (m.includes(k)) return k;
  }
  if (/\bclosed\b/.test(m)) return "closed";
  if (m.includes("not_found")) return "not_found";
  if (code === "PGRST202" || code === "PGRST205" || code === "42P01" || /could not find the (function|table)/i.test(m)) return "unavailable";
  return "generic";
}

/** Days an item has been held, counted in Addis Ababa days. */
export function daysHeld(foundOn: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${foundOn}T00:00:00Z`)) / 86_400_000);
}

export function canDispose(foundOn: string, today: string, role: string): boolean {
  return (role === "owner" || role === "manager") && daysHeld(foundOn, today) >= DISPOSE_AFTER_DAYS;
}
