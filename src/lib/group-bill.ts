/** The bills of all rooms one guest has at the same time, on one paper. */
export type RoomBill = { id: string; roomNumber: string; roomTypeName: string; checkIn: string; checkOut: string; nights: number; nightlyRate: number; room: number; charges: number; paid: number; balance: number };
export type GroupBill = { rooms: RoomBill[]; room: number; charges: number; paid: number; balance: number };

const add = (list: readonly number[]) => list.reduce((n, x) => n + Math.round(x * 100), 0) / 100;

export function groupBill(rooms: readonly RoomBill[]): GroupBill {
  return {
    rooms: [...rooms].sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, "en", { numeric: true }) || a.checkIn.localeCompare(b.checkIn)),
    room: add(rooms.map((r) => r.room)),
    charges: add(rooms.map((r) => r.charges)),
    paid: add(rooms.map((r) => r.paid)),
    balance: add(rooms.map((r) => r.balance)),
  };
}
