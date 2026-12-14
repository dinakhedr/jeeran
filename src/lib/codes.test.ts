import { describe, expect, it } from "vitest";
import { CODE_LENGTH, generateCode, hashCode, normalizeCode, normalizePhone, verifyCode } from "./codes";

describe("access codes", () => {
  it("makes readable codes", () => {
    const re = new RegExp(`^[A-HJKMNP-Z2-9]{${CODE_LENGTH}}$`);
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(re);
  });
  it("hashes and verifies", async () => {
    const h = await hashCode("K7M4QX");
    expect(h).not.toContain("K7M4QX");
    expect(await verifyCode("K7M4QX", h)).toBe(true);
    expect(await verifyCode("K7M4QY", h)).toBe(false);
    expect(await verifyCode("K7M4QX", "junk")).toBe(false);
  });
  it("normalizes what people type", () => {
    expect(normalizeCode(" k7m-4qx ")).toBe("K7M4QX");
    expect(normalizePhone("+20 100 123 4567")).toBe("01001234567");
    expect(normalizePhone("00201001234567")).toBe("01001234567");
    expect(normalizePhone("٠١٠٠١٢٣٤٥٦٧")).toBe("01001234567");
    expect(normalizePhone("1001234567")).toBe("01001234567");
  });
});
