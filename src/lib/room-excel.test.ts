import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { readRoomsExcel } from "./room-excel";
import { validateDrafts } from "./room-gen";

const book = (sheets: Record<string, unknown[][]>) => {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
};
const ok = (r: ReturnType<typeof readRoomsExcel>) => {
  if ("error" in r) throw new Error(r.error);
  return r;
};

describe("rooms from an Excel file", () => {
  it("reads Room, Floor, Beds, Rent per bed and Gender, and skips the Total row", () => {
    const r = ok(
      readRoomsExcel(
        book({
          Rooms: [
            ["Room", "Floor", "Beds in room", "Rent per bed (₹ per month)", "Gender", "Rent if every bed is full (₹)"],
            ["101", "1", 6, 5500, "MALE", 33000],
            ["102", "1", 4, 7000, "MALE", 28000],
            ["Total", "", 10, "", "", 61000],
          ],
        }),
      ),
    );
    expect(r.rows).toEqual([
      { number: "101", floor: "1", sharing: 6, rent: 5500 },
      { number: "102", floor: "1", sharing: 4, rent: 7000 },
    ]);
    expect(r.gender).toBe("MALE");
  });

  it("finds the table on a later sheet, under a title, with other headings", () => {
    const r = ok(
      readRoomsExcel(
        book({
          Details: [["Elite PG"], ["Advance", 4000]],
          Sheet2: [["My PG rooms"], [], ["Room no", "Sharing", "Rent"], [208, 2, "₹10,500"], ["A", 1, "15,000"]],
        }),
      ),
    );
    expect(r.rows.map((x) => [x.number, x.sharing, x.rent, x.floor])).toEqual([["208", 2, 10500, null], ["A", 1, 15000, null]]);
    expect(r.gender).toBeNull();
  });

  it("takes a gender only when every room agrees (Gents or Ladies words work too)", () => {
    const head = ["Room", "Beds", "Rent", "Gender"];
    expect(ok(readRoomsExcel(book({ S: [head, ["1", 2, 8000, "Ladies"], ["2", 3, 7000, "female"]] }))).gender).toBe("FEMALE");
    expect(ok(readRoomsExcel(book({ S: [head, ["1", 2, 8000, "Gents"], ["2", 3, 7000, "Ladies"]] }))).gender).toBeNull();
  });

  it("leaves a bad number as 0, so the preview marks the room to fix", () => {
    const r = ok(readRoomsExcel(book({ S: [["Room", "Beds", "Rent"], ["1", "three", 8000], ["2", 3, ""]] })));
    const v = validateDrafts(r.rows, []);
    expect(v.ok).toBe(false);
    expect(v.rows[0].issues).toContain("beds");
    expect(v.rows[1].issues).toContain("rent");
  });

  it("says what is wrong with a file that is not a room table", () => {
    expect(readRoomsExcel(book({ S: [["Name", "Phone"], ["Ravi", 9999999999]] }))).toEqual({ error: "noHeader" });
    expect(readRoomsExcel(book({ S: [["Room", "Beds", "Rent"]] }))).toEqual({ error: "empty" });
    expect(readRoomsExcel(Buffer.from("%PDF-1.4 not a sheet \u0000\u0001"))).toBeTruthy();
  });

  it("refuses more rooms than one go allows", () => {
    const rows: unknown[][] = [["Room", "Beds", "Rent"]];
    for (let i = 1; i <= 301; i++) rows.push([String(i), 2, 6000]);
    expect(readRoomsExcel(book({ S: rows }))).toEqual({ error: "tooMany" });
  });
});

describe("what the file says about the PG itself", () => {
  const rooms = [["Room", "Floor", "Beds", "Rent per bed"], ["101", "1", 6, 5500]];
  it("reads the advance, the refundable part and the area from label and value rows", () => {
    const r = ok(readRoomsExcel(book({ Rooms: rooms, Details: [["Elite Gents PG"], ["Area", "JP Nagar"], ["Advance (₹)", 4000], ["Refundable part of the advance (₹)", 2000]] })));
    expect(r.facts).toEqual({ advance: 4000, refundable: 2000, area: "JP Nagar" });
  });
  it("understands security deposit and amounts typed with commas", () => {
    const r = ok(readRoomsExcel(book({ Rooms: rooms, Info: [["Security deposit", "₹5,000"], ["Refundable deposit", "2,500"]] })));
    expect(r.facts).toMatchObject({ advance: 5000, refundable: 2500 });
  });
  it("leaves them empty when the file does not have them", () => {
    expect(ok(readRoomsExcel(book({ Rooms: rooms }))).facts).toEqual({ advance: null, refundable: null, area: null });
  });
  it("does not mistake the rooms table for facts", () => {
    const r = ok(readRoomsExcel(book({ Rooms: [["Room", "Beds", "Rent", "Deposit"], ["101", 2, 8000, 3000], ["102", 3, 7000, 3000]] })));
    expect(r.facts.area).toBeNull();
    expect(r.rows).toHaveLength(2);
  });
});

describe("a deposit and a refund for each room", () => {
  it("reads the deposit and the refund expected of every room when the file has those columns", () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["Room", "Beds in room", "Rent per bed", "Deposit", "Refund expected"],
      ["101", 3, 8000, 4000, 2000],
      ["102", 2, 10500, "", ""],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rooms");
    const got = readRoomsExcel(Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" })));
    expect("rows" in got && got.rows).toMatchObject([{ number: "101", rent: 8000, advance: 4000, refundable: 2000 }, { number: "102", advance: null, refundable: null }]);
  });
  it("adds no deposit columns when the file has none", () => {
    const ws = XLSX.utils.aoa_to_sheet([["Room", "Beds", "Rent"], ["1", 2, 9000]]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rooms");
    const got = readRoomsExcel(Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" })));
    expect("rows" in got && got.rows[0]).not.toHaveProperty("advance");
  });
});
