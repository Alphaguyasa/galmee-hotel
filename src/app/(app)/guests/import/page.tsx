import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GuestImportForm } from "@/components/hotel/guest-import-form";
import { listGuestPhones } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

export default async function ImportGuestsPage() {
  const { profile } = await getSession();
  if (profile.role === "staff") redirect("/guests");
  const [t, phones] = await Promise.all([getTranslations("guestImport"), listGuestPhones()]);

  return (
    <div className="grid max-w-md min-w-0 gap-4">
      <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
      <p>{t("intro")}</p>
      <p className="text-sm text-muted-foreground">{t("format")}</p>
      <GuestImportForm existingPhones={phones} />
    </div>
  );
}
