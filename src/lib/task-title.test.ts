import { describe, expect, it } from "vitest";
import { makeT } from "./i18n";
import { taskTitle } from "./task-title";
import { SCHEDULED_KINDS } from "./tasks-rules";

const t = makeT("en");
const fmt = { amt: (n: number) => `₹${n}` };

describe("task titles", () => {
  it("says how long a complaint has been open in days once it passes two days", () => {
    expect(taskTitle(t, "COMPLAINT", { title: "Leaking tap", hours: 3 }, fmt)).toBe("Fix: Leaking tap (open for 3 hours)");
    expect(taskTitle(t, "COMPLAINT", { title: "Leaking tap", hours: 47 }, fmt)).toBe("Fix: Leaking tap (open for 47 hours)");
    expect(taskTitle(t, "COMPLAINT", { title: "Leaking tap", hours: 3634 }, fmt)).toBe("Fix: Leaking tap (open for 151 days)");
  });
  it("says by how much a service is late", () => {
    expect(taskTitle(t, "SERVICE", { title: "RO filter", late: 71 }, fmt)).toBe("RO filter is 71 days late. Get it done.");
    expect(taskTitle(t, "SERVICE", { title: "RO filter", late: 0 }, fmt)).toBe("RO filter is due. Get it done.");
  });
  it("the cleaning round keeps its real time even when the list is made late; a complaint does not", () => {
    expect(SCHEDULED_KINDS).toContain("CLEAN");
    expect(SCHEDULED_KINDS).not.toContain("COMPLAINT");
  });
});
