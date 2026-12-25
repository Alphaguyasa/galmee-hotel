// @vitest-environment jsdom
/**
 * Accessibility check for the hotel's form parts: the shared fields, the
 * money form, check-in, lost-and-found and guest import, rendered the way
 * their pages render them, in all three languages, through axe-core's WCAG 2.1
 * A/AA rules (labels, names, ids, roles). Colour contrast is checked on the
 * tokens by src/lib/galmee/contrast.test.ts.
 */
import { createElement, type FC, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import am from "../../messages/am.json";
import en from "../../messages/en.json";
import om from "../../messages/om.json";
import { axeViolations } from "@/lib/galmee/a11y-check";
import { CheckInForm } from "./hotel/check-in-form";
import { DateField, SelectField } from "./hotel/fields";
import { GuestImportForm } from "./hotel/guest-import-form";
import { LostItemForm } from "./hotel/lost-found";
import { MoneyForm } from "./hotel/money-form";

// Forms post to server actions and use the app router; the check only renders them.
vi.mock("@/actions/lost-found", () => ({ addLostItemAction: async () => undefined, closeLostItemAction: async () => undefined, notifyLostItemAction: async () => undefined }));
vi.mock("@/actions/guests", () => ({ importGuestsAction: async () => undefined, payBalanceAction: async () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {}, replace() {} }), usePathname: () => "/" }));

const MESSAGES = { en, am, om } as const;
const LANGS = ["en", "am", "om"] as const;
const Intl = NextIntlClientProvider as unknown as FC<{ locale: string; messages: object; timeZone: string; children?: ReactNode }>;

/** A component's props, so children can go in as createElement's third argument. */
type Props<C extends (p: never) => unknown> = Parameters<C>[0];

const amountField = () =>
  createElement("div", null, createElement("label", { htmlFor: "amount" }, "Amount"), createElement("input", { id: "amount", name: "amount", inputMode: "decimal" }));

const cases: [string, () => ReactElement][] = [
  ["DateField", () => createElement(DateField, { name: "checkIn", label: "Check-in", defaultValue: "2026-12-21" })],
  ["DateField (optional, empty)", () => createElement("div", null, createElement(DateField, { name: "until", label: "Until", defaultValue: "", required: false }), amountField())],
  ["SelectField", () => createElement(SelectField, { name: "room", label: "Room", options: [{ value: "101", label: "101" }, { value: "102", label: "102" }] })],
  ["MoneyForm", () => createElement(MoneyForm, { rpc: "ht_pay_stay", submitLabel: "Record payment", doneLabel: "Saved" } as Props<typeof MoneyForm>, amountField())],
  ["CheckInForm", () => createElement(CheckInForm, { submitLabel: "Check in" } as Props<typeof CheckInForm>, amountField())],
  ["LostItemForm", () => createElement(LostItemForm, { stays: [{ id: "s1", label: "Room 101 · Abebe" }] })],
  ["GuestImportForm", () => createElement(GuestImportForm, { known: { phones: ["251911000000"], namesWithoutPhone: [] } })],
];

const render = (el: ReactElement, lang: (typeof LANGS)[number]) =>
  renderToStaticMarkup(createElement(Intl, { locale: lang, messages: MESSAGES[lang], timeZone: "Africa/Addis_Ababa" }, el));

describe("hotel forms pass axe (WCAG 2.1 A/AA, contrast checked on the tokens)", () => {
  for (const [name, el] of cases) {
    it(name, async () => {
      for (const lang of LANGS) {
        const html = render(el(), lang);
        expect(html, `${name} (${lang}) renders a field`).toMatch(/<(input|select|textarea)\b/);
        expect(await axeViolations(html, lang), `${name} (${lang})`).toEqual([]);
      }
    });
  }
});
