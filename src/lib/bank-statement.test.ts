import { describe, expect, it } from "vitest";
import { compareWithStatement, parseCsv, parseStatement, toPaise } from "./bank-statement";

const CSV = [
  "Account Statement of 7087",
  "Txn Date,Description,Ref No,Debit,Credit,Balance",
  '08/11/2026,"UPI/CR/631289246577/AJINKYA/SBIN",631289246577,,"6,999.77","1,20,000.00"',
  "08/11/2026,UPI/CR/500000000002/RAVI,500000000002,,7000.00,127000.00",
  "09/11/2026,UPI/DR/111111111111/SHOP,111111111111,250.00,,126750.00",
  "09/11/2026,UPI/CR/700000000003/ASHA,700000000003,,5000.00,131750.00",
].join("\n");

const pay = (id: number, utr: string | null, exactPaise: number, creditedRupees = Math.round(exactPaise / 100)) => ({ id, utr, exactPaise, creditedRupees });

describe("bank statement", () => {
  it("reads quoted cells, other separators and amounts", () => {
    expect(parseCsv('a;b;"c;d"\n1;2;3')).toEqual([["a", "b", "c;d"], ["1", "2", "3"]]);
    expect(toPaise("₹ 6,999.77")).toBe(699977);
    expect(toPaise("abc")).toBeNull();
  });

  it("finds the credit column", () => {
    const st = parseStatement(CSV);
    expect(st.creditColumn).toBe(true);
    expect(st.rows[0].credit).toBe(699977);
  });

  it("matches on UTR and exact amount", () => {
    const r = compareWithStatement([pay(1, "631289246577", 699977, 7000)], parseStatement(CSV));
    expect(r[0]).toMatchObject({ status: "MATCHED", addRupees: 0 });
  });

  it("a UTR that is not in the statement goes back on the dues in full", () => {
    const r = compareWithStatement([pay(2, "999999999999", 600000, 6000)], parseStatement(CSV));
    expect(r[0]).toMatchObject({ status: "MISSING", addRupees: 6000, bankPaise: null });
  });

  it("the bank got less: only the missing part goes back on the dues", () => {
    const r = compareWithStatement([pay(3, "700000000003", 650000, 6500)], parseStatement(CSV));
    expect(r[0]).toMatchObject({ status: "SHORT", bankPaise: 500000, addRupees: 1500 });
  });

  it("the bank got more: nothing is added", () => {
    const r = compareWithStatement([pay(4, "700000000003", 400000, 4000)], parseStatement(CSV));
    expect(r[0]).toMatchObject({ status: "MORE", addRupees: 0 });
  });

  it("a payment without a UTR cannot be checked", () => {
    expect(compareWithStatement([pay(5, null, 100000, 1000)], parseStatement(CSV))[0].status).toBe("NO_UTR");
  });

  it("without a credit column, the exact amount anywhere on the line counts", () => {
    const st = parseStatement("Date,Narration,Amount\n08/11/2026,UPI 631289246577,6999.77");
    expect(compareWithStatement([pay(6, "631289246577", 699977)], st)[0].status).toBe("MATCHED");
    expect(compareWithStatement([pay(7, "631289246577", 700000)], st)[0].status).toBe("AMOUNT_UNREAD");
  });
});
