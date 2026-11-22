/** How full a room is. Pure, used by the room cards and the bed picker. */
export type RoomFill = "FULL" | "PARTLY" | "EMPTY";

export function roomFill(beds: { filled: boolean }[]): RoomFill {
  const n = beds.filter((b) => b.filled).length;
  if (beds.length > 0 && n === beds.length) return "FULL";
  return n > 0 ? "PARTLY" : "EMPTY";
}

/**
 * Rooms to offer when placing a new tenant. With "fill partly filled rooms first" on, only rooms where
 * someone already stays (and a bed is free) are shown, so fewer rooms are in use (light, fan, cleaning).
 * If no such room exists, every room with a free bed is shown.
 */
export function roomsToOffer<R extends { beds: { filled: boolean }[] }>(rooms: R[], partlyFirst: boolean): { rooms: R[]; fellBack: boolean } {
  const withFree = rooms.filter((r) => r.beds.some((b) => !b.filled));
  if (!partlyFirst) return { rooms: withFree, fellBack: false };
  const partly = withFree.filter((r) => roomFill(r.beds) === "PARTLY");
  return partly.length ? { rooms: partly, fellBack: false } : { rooms: withFree, fellBack: withFree.length > 0 };
}

/**
 * Who a room is for. A room set to Boys or Girls is for that gender. An open room takes the gender of
 * the people already in it, when they are all the same. Otherwise it is open to anyone.
 */
export function roomGender(room: { gender: string | null; occupantGenders: (string | null)[] }): string | null {
  if (room.gender === "MALE" || room.gender === "FEMALE") return room.gender;
  const known = room.occupantGenders.filter((g): g is string => g === "MALE" || g === "FEMALE");
  return known.length > 0 && known.every((g) => g === known[0]) ? known[0] : null;
}

/** True when a tenant of this gender may be placed in the room. With no gender chosen yet, every room fits. */
export function roomFits(room: { gender: string | null; occupantGenders: (string | null)[] }, gender: string | null): boolean {
  if (gender !== "MALE" && gender !== "FEMALE") return true;
  const g = roomGender(room);
  return g === null || g === gender;
}
