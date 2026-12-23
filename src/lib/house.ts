/** What every guest asks for: Wi-Fi, breakfast, when to leave the room. */
export type House = { wifiName: string | null; wifiPassword: string | null; breakfast: string | null; leaveBy: string | null; notes: string | null };

export const houseIsEmpty = (h: House) => !h.wifiName && !h.breakfast && !h.leaveBy && !h.notes;

/** The code a phone camera reads to join a Wi-Fi network; ; , : " and \ have a meaning in it and are escaped. */
export function wifiCode(name: string, password: string | null): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
  return password ? `WIFI:T:WPA;S:${esc(name)};P:${esc(password)};;` : `WIFI:T:nopass;S:${esc(name)};;`;
}
