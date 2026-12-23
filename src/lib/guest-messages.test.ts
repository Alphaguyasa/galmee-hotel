import { describe, expect, it } from "vitest";
import { comingMessages, lateMessages, MESSAGE_LANGS, owedMessages } from "./guest-messages";

const stay = (id: string, room: string, over = {}) => ({ id, room, guest: "Abel Tesfaye", phone: "0911300001", checkIn: "2026-12-24", checkOut: "2026-12-26", ...over });

describe("messages to guests", () => {
  it("one message for a guest with several rooms", () => {
    const m = comingMessages("Selam Hotel", "en", [stay("1", "101"), stay("2", "102", { phone: "+251 911 300 001" }), stay("3", "201", { guest: "Hana", phone: null, checkOut: "2026-12-25" })]);
    expect(m.map((x) => [x.name, x.detail])).toEqual([["Abel Tesfaye", "101, 102 · Tahsas 15, 2019"], ["Hana", "201 · Tahsas 15, 2019"]]);
    expect(m[0].text).toBe("Hello Abel Tesfaye, we expect you tomorrow, Tahsas 15, 2019, at Selam Hotel (2 nights). Rooms: 2. If your plans change, please tell us.");
    expect(m[1].text).toContain("(1 night).");
  });

  it("asks who did not come and says what is owed", () => {
    expect(lateMessages("Selam Hotel", "en", [stay("1", "101")])[0].text).toBe("Hello Abel Tesfaye, you booked a room at Selam Hotel for Tahsas 15, 2019 and have not come yet. Are you still coming? Please answer; otherwise we give the room to another guest.");
    const owed = owedMessages("Selam Hotel", "en", "2026-12-23", [{ id: "a", name: "A", phone: null, balance: 10 }, { id: "b", name: "B", phone: null, balance: 1200 }, { id: "c", name: "C", phone: null, balance: 0 }]);
    expect(owed.map((m) => m.text)).toEqual(["Hello B, 1,200.00 birr is still to pay at Selam Hotel. If you have paid, sorry, and thank you.", "Hello A, 10.00 birr is still to pay at Selam Hotel. If you have paid, sorry, and thank you."]);
  });

  it("the room number stays inside the hotel", () => {
    for (const lang of MESSAGE_LANGS) for (const make of [comingMessages, lateMessages]) expect(make("Selam", lang, [stay("1", "777")])[0].text).not.toContain("777");
  });
});
