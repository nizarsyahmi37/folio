import { describe, expect, it } from "vitest";
import { ar } from "./ar";
import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { createTranslator, formatMessage, getMessages } from "./index";
import { ja } from "./ja";
import { zh } from "./zh";

const keys = Object.keys(en).sort();

describe("translations", () => {
  it.each(Object.entries({ ar, de, es, fr, ja, zh }))("%s has every message and no others", (_, messages) => {
    expect(Object.keys(messages).sort()).toEqual(keys);
  });

  it.each(Object.entries({ ar, de, es, fr, ja, zh }))("%s keeps every placeholder", (_, messages) => {
    const placeholders = (value: unknown) =>
      [...JSON.stringify(value).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((n) => n !== "count");
    for (const key of keys) {
      const own = new Set(placeholders(messages[key as keyof typeof messages]));
      for (const name of placeholders(en[key as keyof typeof en])) expect(own, `${key}: {${name}}`).toContain(name);
    }
  });
});

describe("getMessages", () => {
  it("falls back from a region to its language, then to English", () => {
    expect(getMessages("fr-CA").newTab).toBe(fr.newTab);
    expect(getMessages("xx").newTab).toBe(en.newTab);
  });
});

describe("formatMessage", () => {
  it("fills placeholders and leaves unknown ones", () => {
    expect(formatMessage("en", "Hi {name}, {missing}", { name: "Ada" })).toBe("Hi Ada, {missing}");
  });

  it("picks the plural form by the language's rules", () => {
    const message = { zero: "none", one: "{count} page", other: "{count} pages" };
    expect(formatMessage("en", message, { count: 0 })).toBe("none");
    expect(formatMessage("en", message, { count: 1 })).toBe("1 page");
    expect(formatMessage("en", message, { count: 1200 })).toBe("1,200 pages");
    expect(formatMessage("de", message, { count: 1200 })).toBe("1.200 pages");
  });

  it("uses Arabic's dual and few forms", () => {
    const t = createTranslator("ar");
    const forms = new Set([1, 2, 3, 11, 100].map((count) => t("pageCount", { count })));
    expect(forms.size).toBeGreaterThanOrEqual(4);
  });
});
