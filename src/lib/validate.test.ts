import { describe, expect, it } from "vitest";
import { parseAmount, parseDate, parseMonth, parsePhone, payDate } from "./validate";

describe("form parsing", () => {
  it("reads amounts", () => {
    expect(parseAmount("1,250.5")).toBe(1250.5);
    expect(parseAmount("٤٠٠")).toBe(400);
    expect(parseAmount("0")).toBe(null);
    expect(parseAmount("-5")).toBe(null);
    expect(parseAmount("1.234")).toBe(null);
    expect(parseAmount("abc")).toBe(null);
  });
  it("reads dates and months", () => {
    expect(parseDate("2026-02-29")).toBe(null);
    expect(parseDate("2028-02-29")).toBe("2028-02-29");
    expect(parseMonth("2026-12")).toBe("2026-12-01");
    expect(parseMonth("2026-13")).toBe(null);
  });
  it("finds the pay date", () => {
    expect(payDate("2026-02-01", null)).toBe("2026-02-28");
    expect(payDate("2026-12-01", null)).toBe("2026-12-31");
    expect(payDate("2026-02-01", 15)).toBe("2026-02-15");
  });
});

describe("parsePhone", () => {
  it("accepts local, international and Arabic digits", () => {
    expect(parsePhone("0100 123 4567")).toBe("01001234567");
    expect(parsePhone("+20-100-123-4567")).toBe("+201001234567");
    expect(parsePhone("٠١٠٠١٢٣٤٥٦٧")).toBe("01001234567");
    expect(parsePhone("  ")).toBe("");
  });
  it("rejects junk", () => {
    expect(parsePhone("abc")).toBeNull();
    expect(parsePhone("12")).toBeNull();
  });
});
