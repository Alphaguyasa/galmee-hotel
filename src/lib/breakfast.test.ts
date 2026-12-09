import { describe, expect, it } from "vitest";
import { breakfastList, type BreakfastStay } from "./breakfast";

const stay = (over: Partial<BreakfastStay>): BreakfastStay => ({
  room: "101",
  guest: "Guest",
  adults: 1,
  children: 0,
  status: "in_house",
  checkIn: "2026-12-08",
  checkOut: "2026-12-10",
  checkedOutAt: null,
  ...over,
});

const MORNING = "2026-12-09";

describe("breakfastList", () => {
  it("lists guests in the house who arrived before the morning", () => {
    const list = breakfastList([stay({ guest: "Hana", adults: 2, children: 1 })], MORNING);
    expect(list.rows).toEqual([{ room: "101", guest: "Hana", adults: 2, children: 1, leavesToday: false }]);
    expect(list).toMatchObject({ rooms: 1, adults: 2, children: 1 });
  });

  it("leaves out guests arriving that day and reservations that never arrived", () => {
    const list = breakfastList(
      [
        stay({ checkIn: MORNING, checkOut: "2026-12-11" }),
        stay({ room: "102", status: "reserved", checkIn: "2026-12-08" }),
        stay({ room: "103", status: "no_show" }),
        stay({ room: "104", status: "cancelled" }),
      ],
      MORNING,
    );
    expect(list.rows).toEqual([]);
    expect(list).toMatchObject({ rooms: 0, adults: 0, children: 0 });
  });

  it("keeps a guest who checked out that morning (Addis time) and flags them", () => {
    // 05:30 UTC on the 9th is 08:30 in Addis on the 9th.
    const list = breakfastList(
      [stay({ status: "checked_out", checkOut: MORNING, checkedOutAt: "2026-12-09T05:30:00Z" })],
      MORNING,
    );
    expect(list.rows[0]?.leavesToday).toBe(true);
  });

  it("drops a guest who left the day before, even late in the evening", () => {
    // 20:30 UTC on the 8th is 23:30 in Addis on the 8th.
    const list = breakfastList(
      [stay({ status: "checked_out", checkedOutAt: "2026-12-08T20:30:00Z" })],
      MORNING,
    );
    expect(list.rows).toEqual([]);
  });

  it("counts a 21:30 UTC checkout as the next Addis day", () => {
    const list = breakfastList(
      [stay({ status: "checked_out", checkedOutAt: "2026-12-08T21:30:00Z" })],
      MORNING,
    );
    expect(list.rows).toHaveLength(1);
  });

  it("keeps a guest past their check-out date who is still in the house, flagged as leaving", () => {
    const list = breakfastList([stay({ checkIn: "2026-12-05", checkOut: "2026-12-08" })], MORNING);
    expect(list.rows[0]?.leavesToday).toBe(true);
  });

  it("sorts rooms by number and counts each room once", () => {
    const list = breakfastList(
      [
        stay({ room: "110", guest: "B" }),
        stay({ room: "12", guest: "C" }),
        stay({ room: "110", guest: "A" }),
        stay({ room: "9", guest: "D", adults: 3 }),
      ],
      MORNING,
    );
    expect(list.rows.map((r) => `${r.room}${r.guest}`)).toEqual(["9D", "12C", "110A", "110B"]);
    expect(list).toMatchObject({ rooms: 3, adults: 6 });
  });
});
