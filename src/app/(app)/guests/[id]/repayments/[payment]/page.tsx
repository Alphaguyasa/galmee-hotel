import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { takeRepaymentBack } from "@/actions/guests";
import { RepaymentVoidForm } from "@/components/galmee/repayment-void-form";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { voidStrings } from "@/lib/galmee/repayment-void";
import { formatBirr } from "@/lib/money";
import { addisToday } from "@/lib/room-board";
import { getGuest } from "@/server/dal/hotel";
import { getRepayment, getStatementMarks } from "@/server/dal/repayment-voids";
import { getSession } from "@/server/dal/session";
import { uuidParam } from "@/server/validation";

/** One payment on a guest's balance, and the way to take it back when it was written down by mistake (owner and managers). */
export default async function RepaymentPage({ params }: { params: Promise<{ id: string; payment: string }> }) {
  const { id, payment } = await params;
  if (!uuidParam.safeParse(id).success || !uuidParam.safeParse(payment).success) notFound();
  const [guest, repayment, marks, { profile }, t, tStay, locale] = await Promise.all([
    getGuest(id), getRepayment(id, payment), getStatementMarks(id), getSession(), getTranslations("statement"), getTranslations("stay"), getLocale() as Promise<Locale>,
  ]);
  if (!guest || !repayment || !marks) notFound();
  if (profile.role !== "owner" && profile.role !== "manager") redirect(`/guests/${id}`);
  const s = voidStrings(locale);
  const method = tStay.has(`methods.${repayment.method}`) ? tStay(`methods.${repayment.method}`) : repayment.method;
  return (
    <div className="grid max-w-xl gap-4">
      <Link href={`/guests/${id}`} className="inline-flex min-h-12 w-fit items-center text-sm font-semibold text-primary">
        {t("back", { name: guest.name })}
      </Link>
      <h1 className="text-[1.5625rem] leading-tight font-bold">{s.title}</h1>
      <p>{s.lead}</p>
      <div className="grid gap-1 rounded-md border bg-card p-4">
        <p className="font-semibold break-words">{guest.name}</p>
        <p className="num text-2xl font-bold">{formatBirr(repayment.amount, locale)}</p>
        <p className="num text-sm break-words text-muted-foreground">
          {[formatEthiopianDate(repayment.at, locale), method, repayment.reference, repayment.by].filter(Boolean).join(" · ")}
        </p>
      </div>
      {addisToday(new Date(repayment.at)) !== addisToday() ? <p className="rounded-md border p-3 text-sm font-semibold">{s.otherDay}</p> : null}
      <RepaymentVoidForm lang={locale} paymentId={repayment.id} backHref={`/guests/${id}`} onVoid={takeRepaymentBack} />
    </div>
  );
}
