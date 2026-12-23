/** Messages to guests from the hotel's own phone: who comes tomorrow, who was expected and did not come, and what is still to pay. */
import { shareAmount } from "@/lib/galmee/balance-share";
import { formatEthDay, type EthLang } from "@/lib/galmee/eth-calendar";
import type { PhoneMessage } from "@/lib/galmee/phone-messages";

export const MESSAGE_LANGS = ["am", "om", "en"] as const;
export type Expected = { id: string; guest: string; phone: string | null; checkIn: string; checkOut: string };
export type Owing = { id: string; name: string; phone: string | null; balance: number };

const clip = (s: string, n: number) => (s.trim().length > n ? `${s.trim().slice(0, n - 1)}…` : s.trim());
const digits = (phone: string | null) => (phone ?? "").replace(/\D/g, "").replace(/^251/, "0");

type Words = {
  hello: (name: string) => string;
  coming: (hotel: string, day: string, nights: number) => string;
  rooms: (n: number) => string;
  change: string;
  late: (hotel: string, day: string) => string;
  still: string;
  owed: (hotel: string, amount: string) => string;
  paid: string;
};
const WORDS: Record<EthLang, Words> = {
  am: {
    hello: (n) => `ሰላም ${n}፣`,
    coming: (h, d, n) => `ነገ ${d} በ${h} እንጠብቅዎታለን (${n} ሌሊት)።`,
    rooms: (n) => `ክፍሎች፦ ${n}።`,
    change: "ዕቅድዎ ከተቀየረ እባክዎ ያሳውቁን።",
    late: (h, d) => `በ${h} ለ${d} ክፍል ይዘው ነበር፤ እስካሁን አልመጡም።`,
    still: "አሁንም ይመጣሉ? እባክዎ ይመልሱልን፤ አለበለዚያ ክፍሉን ለሌላ እንግዳ እንሰጣለን።",
    owed: (h, a) => `በ${h} ያልተከፈለ ቀሪ ${a} ብር አለ።`,
    paid: "ከፍለው ከሆነ ይቅርታ፤ እናመሰግናለን።",
  },
  om: {
    hello: (n) => `Akkam ${n},`,
    coming: (h, d, n) => `boru, ${d}, ${h} keessatti isin eegna (halkan ${n}).`,
    rooms: (n) => `Kutaalee: ${n}.`,
    change: "Karoorri keessan yoo jijjiirame maaloo nu beeksisaa.",
    late: (h, d) => `${h} keessatti ${d}f kutaa qabattanii turtan; ammaaf hin dhufne.`,
    still: "Ammas ni dhuftuu? Maaloo nuuf deebisaa; yoo kanaan achii kutaa sana keessummaa biraaf kennina.",
    owed: (h, a) => `${h} keessatti kan hin kaffalamne birrii ${a} jira.`,
    paid: "Yoo kaffaltanii jiraattan dhiifama; galatoomaa.",
  },
  en: {
    hello: (n) => `Hello ${n},`,
    coming: (h, d, n) => `we expect you tomorrow, ${d}, at ${h} (${n} ${n === 1 ? "night" : "nights"}).`,
    rooms: (n) => `Rooms: ${n}.`,
    change: "If your plans change, please tell us.",
    late: (h, d) => `you booked a room at ${h} for ${d} and have not come yet.`,
    still: "Are you still coming? Please answer; otherwise we give the room to another guest.",
    owed: (h, a) => `${a} birr is still to pay at ${h}.`,
    paid: "If you have paid, sorry, and thank you.",
  },
};

const nights = (s: Expected) => Math.max(1, Math.round((Date.parse(`${s.checkOut}T00:00:00Z`) - Date.parse(`${s.checkIn}T00:00:00Z`)) / 86_400_000));

/** One message per guest and pair of days, however many rooms; `detail` says the rooms on the hotel's own screen. */
function byGuest(stays: readonly Expected[]): Expected[][] {
  const groups = new Map<string, Expected[]>();
  for (const s of stays) {
    const key = `${digits(s.phone) || s.guest.trim().toLowerCase()}|${s.checkIn}|${s.checkOut}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups.values()];
}

function expected(kind: "coming" | "late", hotel: string, lang: EthLang, stays: readonly (Expected & { room: string })[]): PhoneMessage[] {
  const w = WORDS[lang];
  const roomOf = new Map(stays.map((s) => [s.id, s.room]));
  return byGuest(stays).map((group) => {
    const s = group[0];
    const day = formatEthDay(s.checkIn, lang, false);
    const said = kind === "coming" ? [w.coming(clip(hotel, 60), day, nights(s)), group.length > 1 ? w.rooms(group.length) : null, w.change] : [w.late(clip(hotel, 60), day), w.still];
    return {
      key: `${kind}:${group.map((g) => g.id).sort().join(",")}:${s.checkIn}`,
      name: s.guest,
      detail: `${group.map((g) => roomOf.get(g.id)).join(", ")} · ${day}`,
      phone: s.phone,
      text: [w.hello(clip(s.guest, 40)), ...said].filter(Boolean).join(" "),
    };
  });
}

export const comingMessages = (hotel: string, lang: EthLang, stays: readonly (Expected & { room: string })[]) => expected("coming", hotel, lang, stays);
export const lateMessages = (hotel: string, lang: EthLang, stays: readonly (Expected & { room: string })[]) => expected("late", hotel, lang, stays);

/** Guests with an open balance, the largest first. Another sum or another month is another message. */
export function owedMessages(hotel: string, lang: EthLang, today: string, guests: readonly Owing[]): PhoneMessage[] {
  const w = WORDS[lang];
  return guests
    .filter((g) => g.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .map((g) => ({
      key: `owed:${g.id}:${g.balance}:${today.slice(0, 7)}`,
      name: g.name,
      detail: shareAmount(g.balance),
      phone: g.phone,
      text: [w.hello(clip(g.name, 40)), w.owed(clip(hotel, 60), shareAmount(g.balance)), w.paid].join(" "),
    }));
}
