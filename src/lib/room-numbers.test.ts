import { describe, expect, it } from "vitest";
import { roomNumbers } from "./room-numbers";

describe("rooms typed in one go", () => {
  it.each([
    ["101", ["101"]],
    ["101-103, 201", ["101", "102", "103", "201"]],
    ["101 – 102፣ 102; 205", ["101", "102", "205"]],
    ["A9-A11", ["A9", "A10", "A11"]],
    ["A9-11", ["A9", "A10", "A11"]],
    ["008-010", ["008", "009", "010"]],
    ["Villa 1, Villa-2, 12-B", ["Villa 1", "Villa-2", "12-B"]],
  ])("reads %s", (typed, rooms) => expect(roomNumbers(typed)).toEqual(rooms));

  it.each(["", " , ", "110-101", "1-500", "1-60, 101-160", "The presidential suite"])("refuses %s", (typed) => expect(roomNumbers(typed)).toBeNull());
});
