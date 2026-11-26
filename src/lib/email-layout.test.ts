import { describe, expect, it } from "vitest";
import { renderEmail } from "./email-layout";

describe("tenant email layout", () => {
  const base = { pg: "Sunrise <PG>", lead: "Rent ₹8,000 is overdue.", url: "https://neravupg.com/pay/tok#pay", buttonLabel: "Open My PG", footer: "Sent by Sunrise PG." };
  it("puts the details in the email itself and keeps the My PG link as a button and as a line of text", () => {
    const { html, text } = renderEmail({ ...base, facts: [["Amount", "₹8,000"], ["Pay to (UPI ID)", "sunrise@upi"], ["Empty", ""]] });
    for (const s of ["Rent ₹8,000 is overdue.", "Amount", "₹8,000", "sunrise@upi"]) {
      expect(html).toContain(s);
      expect(text).toContain(s.includes("Amount") ? "Amount: ₹8,000" : s);
    }
    expect(html).toContain('href="https://neravupg.com/pay/tok#pay"');
    expect(text).toContain("https://neravupg.com/pay/tok#pay");
    expect(text).not.toContain("Empty"); // a fact with no value is left out
  });
  it("escapes anything a person could have typed", () => {
    const { html } = renderEmail({ ...base, lead: "<script>alert(1)</script>", facts: [["A", "<b>x</b>"]] });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("Sunrise &lt;PG&gt;");
  });
  it("works without facts or a link", () => {
    const { html, text } = renderEmail({ pg: "P", lead: "Hello", footer: "f" });
    expect(text).toBe("Hello\n\nf");
    expect(html).not.toContain("<a ");
  });
});
