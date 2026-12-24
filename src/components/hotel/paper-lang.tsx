import Link from "next/link";
import { locales, type Locale } from "@/i18n/config";
import { LANG_NAMES } from "@/lib/guest-date";
import { cn } from "@/lib/utils";

/** The language of a paper for the guest, whatever the screen is in; the choice lives in the address like the paper width. */
export function PaperLang({ href, lang, label }: { href: string; lang: Locale; label: string }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2 print:hidden">
      <span className="text-sm text-muted-foreground" aria-hidden>
        {label}
      </span>
      <span className="inline-flex rounded-md border bg-card p-0.5">
        {locales.map((l) => (
          <Link
            key={l}
            href={`${href}${href.includes("?") ? "&" : "?"}lang=${l}`}
            replace
            scroll={false}
            prefetch={false}
            lang={l}
            aria-current={l === lang ? "true" : undefined}
            className={cn("inline-flex min-h-11 items-center rounded-sm px-3 text-sm font-semibold", l === lang ? "bg-primary text-primary-foreground" : "text-foreground")}
          >
            {LANG_NAMES[l]}
          </Link>
        ))}
      </span>
    </nav>
  );
}
