import type { TrustChecklist } from "@/lib/galmee/trust";

/**
 * Claims checklist for the trust page of this app. A feature is `live` only when it has
 * shipped here and the evidence named next to it passes. Repo paths are checked by
 * `trust-claims.test.ts`; database facts are re-read before a feature is switched on.
 * When a pending feature ships, set it live in the same commit as its test.
 */
export const TRUST_CHECKLIST: TrustChecklist = {
  tenant_isolation: { live: true, evidence: "supabase/tests/core_rls_test.sql supabase/tests/ht_rls_test.sql" },
  // Hotel words: guest ID photos have a fixed life (ht_id_photo_retention, daily job live since 2026-11-29).
  staff_logins: {
    live: true,
    evidence: "src/components/galmee/staff.test.ts supabase/tests/ht_id_photo_view_test.sql supabase/tests/ht_id_photo_retention_test.sql",
    text: {
      en: "You, and the staff you invite, each with their own login and limits. Photos of guests' ID cards are deleted one year after the stay ends.",
      am: "እርስዎ እና እርስዎ የጋበዟቸው ሠራተኞች፣ እያንዳንዳቸው በራሳቸው መግቢያና ገደብ። የእንግዶች መታወቂያ ፎቶዎች ቆይታው ካለቀ ከአንድ ዓመት በኋላ ይሰረዛሉ።",
      om: "Isin, fi hojjettoota isin affeertan, tokkoon tokkoon isaanii seensaa fi daangaa mataa isaaniitiin. Suuraaleen waraqaa eenyummaa keessummootaa erga turtiin xumuramee waggaa tokko booda ni haqamu.",
    },
  },
  ledger_no_edit: {
    live: true,
    evidence: "database: no UPDATE policy and no UPDATE grant on payments and the other core ledger tables (since 2026-11-17)",
  },
  // Owners can still delete a payment row (the deletion is written to the audit log). Not claimed until that is closed.
  ledger_no_delete: { live: false, evidence: "" },
  server_copy: { live: true, evidence: "src/lib/offline-money.test.ts src/lib/galmee/offline-queue.test.ts" },
  sign_out_everywhere: { live: false, evidence: "" },
  offline_queue: {
    live: true,
    evidence: "src/lib/offline-money.test.ts src/lib/galmee/offline-queue.test.ts src/lib/galmee/offline-sync.test.ts",
    text: {
      en: "You keep taking payments, adding charges and checking guests in. They are saved on the phone and sent when the network is back, each one only once.",
      am: "ክፍያ መቀበል፣ ሂሳብ መጨመርና እንግዶችን ማስገባት ይቀጥላሉ። በስልኩ ላይ ተቀምጠው ኔትወርክ ሲመለስ ይላካሉ፤ እያንዳንዱ አንድ ጊዜ ብቻ።",
      om: "Kaffaltii fudhachuu, kaffaltii dabaluu fi keessummoota galchuu itti fuftu. Bilbila irratti kuufamanii yeroo neetworkiin deebi'u ergamu; tokkoon tokkoon isaa al tokko qofa.",
    },
  },
  nightly_backups: { live: false, evidence: "" },
  restore_drills: { live: false, evidence: "" },
  csv_export: { live: true, evidence: "src/lib/tenant-export.test.ts" },
  deletion_on_request: { live: false, evidence: "" },
  message_caps: { live: true, evidence: "notification sender: per-business daily cap; booking requests also capped (supabase/tests/ht_request_daily_cap_test.sql)" },
  no_custody: { live: true, evidence: "the app records cash, Telebirr and bank payments; it has no payment collection code" },
  disclosure: { live: true, evidence: "src/lib/galmee/trust.test.ts src/app/.well-known/security.txt/route.ts" },
  monday_numbers: { live: false, evidence: "" },
};

/** Where security reports go (shown on the trust page and in security.txt). */
export const SECURITY_CONTACT = "alphaguyasa@gmail.com";
