"use client";

import { useState } from "react";
import { IdCard } from "lucide-react";
import { useTranslations } from "next-intl";
import { Sheet } from "@/components/galmee/sheet";
import { Button } from "@/components/ui/button";
import { ID_PHOTO_BUCKET } from "@/lib/id-photo";
import { ID_PHOTO_LINK_SECONDS, idPhotoViewError } from "@/lib/id-photo-view";
import { createClient } from "@/lib/supabase/client";

type State =
  | { kind: "closed" }
  | { kind: "loading" }
  | { kind: "open"; url: string }
  | { kind: "error"; key: ReturnType<typeof idPhotoViewError> };

/**
 * Owner/manager button that opens a guest's stored ID photo. Each opening is logged by
 * `ht_id_photo_view`, which returns the private path; Storage then gives a link that
 * works for one minute and is never kept on the page after the sheet closes.
 */
export function IdPhotoView({ stay, guestName, compact = false }: { stay: string; guestName: string; compact?: boolean }) {
  const t = useTranslations("stay");
  const [state, setState] = useState<State>({ kind: "closed" });

  async function open() {
    setState({ kind: "loading" });
    try {
      const supabase = createClient();
      const { data: path, error } = await supabase.rpc("ht_id_photo_view", { p_stay: stay });
      if (error || !path) return setState({ kind: "error", key: idPhotoViewError(error?.message) });
      const signed = await supabase.storage.from(ID_PHOTO_BUCKET).createSignedUrl(path, ID_PHOTO_LINK_SECONDS);
      if (signed.error || !signed.data?.signedUrl) return setState({ kind: "error", key: "photoViewFailed" });
      setState({ kind: "open", url: signed.data.signedUrl });
    } catch {
      setState({ kind: "error", key: "photoViewFailed" });
    }
  }

  return (
    <div className="grid gap-1">
      <Button
        type="button"
        variant="outline"
        size={compact ? "sm" : "default"}
        className={compact ? "h-12 w-fit bg-card" : "bg-card"}
        disabled={state.kind === "loading"}
        onClick={open}
      >
        <IdCard aria-hidden="true" />
        {state.kind === "loading" ? t("photoViewOpening") : t("photoView")}
      </Button>
      <p className="text-sm text-destructive" aria-live="polite">
        {state.kind === "error" ? t(state.key) : ""}
      </p>
      <Sheet
        open={state.kind === "open"}
        onClose={() => setState({ kind: "closed" })}
        title={t("photoViewTitle", { name: guestName })}
        closeLabel={t("photoViewClose")}
      >
        {state.kind === "open" ? (
          <div className="grid gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- one-minute private link, must not go through the image optimiser */}
            <img
              src={state.url}
              alt={t("photoViewAlt", { name: guestName })}
              className="max-h-[60vh] w-full rounded-md border border-border object-contain"
              referrerPolicy="no-referrer"
            />
            <p className="text-sm text-muted-foreground">{t("photoViewLogged")}</p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
