"use client";

import { useState } from "react";
import { SendText } from "@/components/galmee/send-text";
import { locales, type Locale } from "@/i18n/config";
import { LANG_NAMES } from "@/lib/guest-date";

/** A text for one guest in the language the guest reads, sent by the hotel's own phone. */
export function GuestText({ texts, phone, lang, label }: { texts: Record<Locale, string>; phone: string | null; lang: Locale; label: string }) {
  const [picked, setPicked] = useState<Locale>(lang);
  return (
    <div className="grid gap-2">
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {locales.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            aria-pressed={l === picked}
            onClick={() => setPicked(l)}
            className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-accent"
          >
            {LANG_NAMES[l]}
          </button>
        ))}
      </div>
      <p lang={picked} aria-live="polite" className="text-sm break-words whitespace-pre-line text-muted-foreground">
        {texts[picked]}
      </p>
      <SendText key={picked} phone={phone} text={texts[picked]} lang={lang} />
    </div>
  );
}
