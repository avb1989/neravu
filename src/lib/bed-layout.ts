/**
 * Where the beds of a room are drawn. Stand at the door and look in: the beds are lettered in rows, starting with the row nearest the door, left to right,
 * then the next row further in (A B / C D / E F). Row 0 is the one nearest the door, column 0 is the left.
 */
export type BedSpot = { label: string; row: number; col: number };

export function bedLayout(labels: string[]): BedSpot[] {
  const sorted = [...labels].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return sorted.map((label, i) => ({ label, row: Math.floor(i / 2), col: i % 2 }));
}
