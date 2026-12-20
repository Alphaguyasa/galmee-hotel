import { getTranslations } from "next-intl/server";
import { Briefcase } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { LostItemForm, LostItemRow } from "@/components/hotel/lost-found";
import { addisToday } from "@/lib/room-board";
import { listLostItems, recentStayChoices } from "@/server/dal/lost-found";
import { getSession } from "@/server/dal/session";

/** Things guests left behind: log them, tell the guest once, and close them as returned or given away. */
export default async function LostFoundPage() {
  const today = addisToday();
  const [{ enabled, items }, stays, session, t] = await Promise.all([
    listLostItems(today),
    recentStayChoices(today),
    getSession(),
    getTranslations("lostFound"),
  ]);
  return (
    <div className="grid max-w-2xl gap-4">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
      </div>
      {!enabled ? (
        <p className="border-l-2 border-border py-3 pl-4 text-muted-foreground">{t("notYet")}</p>
      ) : (
        <>
          <LostItemForm stays={stays} />
          {items.length === 0 ? (
            <EmptyState icon={Briefcase} message={t("empty")} />
          ) : (
            <ul className="divide-y rounded-md border bg-card px-3">
              {items.map((i) => (
                <LostItemRow key={i.id} item={i} today={today} role={session.profile.role} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
