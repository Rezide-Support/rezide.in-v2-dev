import { describe, expect, it } from "vitest";
import { formatAreaNumber, formatDate, formatNumber, formatPrice, localIsoDate, possessive } from "@/lib/format";

describe("formatDate", () => {
  it("uses three-letter months and UTC days, same on server and browser", () => {
    expect(formatDate("2026-09-02")).toBe("Sep 02, 2026");
    expect(formatDate("2026-10-17T23:30:00Z")).toBe("Oct 17, 2026");
    expect(formatDate("not a date")).toBe("not a date");
  });
});

describe("localIsoDate", () => {
  it("uses the local calendar day, not the UTC one", () => {
    // 01:00 local time on 3 Nov: UTC may still be 2 Nov in zones ahead of UTC (e.g. IST).
    expect(localIsoDate(new Date(2026, 10, 3, 1, 0))).toBe("2026-11-03");
    expect(localIsoDate(new Date(2026, 0, 9, 23, 59))).toBe("2026-01-09");
  });
});

describe("possessive", () => {
  it("drops the extra s after names ending in s", () => {
    expect(possessive("Lodha Group")).toBe("Lodha Group's");
    expect(possessive("Godrej Properties")).toBe("Godrej Properties'");
  });
});

describe("shared number formatters", () => {
  const values = [0, -0, 7, 999, 999.5, 1000, 12_345.678, 1_25_000, 12_50_00_000, -4_500.25, 0.005, NaN, Infinity];

  it.each(values)("write %s exactly as toLocaleString does", (n) => {
    expect(formatNumber(n)).toBe(n.toLocaleString("en-IN"));
    expect(formatAreaNumber(n)).toBe(n.toLocaleString("en-IN", { useGrouping: false }));
  });

  it.each([undefined, 0, 1, 2])("keep prices under a thousand the same with decimals %s", (decimals) => {
    for (const n of values.filter((v) => !(v >= 1000))) {
      const expected = n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      expect(formatPrice(n, { decimals })).toBe(`₹ ${expected}`);
    }
  });
});
