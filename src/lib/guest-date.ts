import { isLocale, type Locale } from "@/i18n/config";
import { formatEthiopianDate, parseGregorian } from "@/lib/ethiopian-date";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * A day on something the guest takes along. English is read by people who do not know the Ethiopian calendar, and
 * "Tahsas 15, 2019" would send them on the wrong day: there the day of their own calendar stands beside it.
 */
export function guestDate(input: Date | string, lang: Locale, options?: { withEra?: boolean }): string {
  const ours = formatEthiopianDate(input, lang, options);
  if (lang !== "en") return ours;
  const { year, month, day } = parseGregorian(input);
  return `${ours} (${day} ${MONTHS[month - 1]} ${year})`;
}

export const LANG_NAMES: Record<Locale, string> = { am: "አማርኛ", om: "Afaan Oromoo", en: "English" };

/** The language of a paper from `?lang=`; the one of the screen when none is asked for. */
export const paperLang = (asked: string | undefined, screen: Locale): Locale => (isLocale(asked) ? asked : screen);
