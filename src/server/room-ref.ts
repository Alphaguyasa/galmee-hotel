import { createHash } from "node:crypto";

/** One reference per room out of the reference of the whole form: sending the form again never books a room twice. */
export function roomRef(form: string, room: string): string {
  const h = createHash("sha256").update(`${form}:${room}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
