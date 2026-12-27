import { ar } from "./ar";
import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { ja } from "./ja";
import type { Message, MessageKey, Messages, Translation } from "./types";
import { zh } from "./zh";

export type { Message, MessageKey, Messages, Translation } from "./types";

/**
 * Interface text by language. To add one, copy en.ts to `<lang>.ts`,
 * translate it and list it here; `pt-BR` uses `pt-BR`, then `pt`, then English.
 */
const translations: Record<string, Translation> = { ar, de, en, es, fr, ja, zh };

/** Every message in `lang`, with English for any the translation leaves out. */
export function getMessages(lang: string): Messages {
  const own = translations[lang] ?? translations[lang.split("-")[0]] ?? {};
  return { ...(en as Messages), ...own };
}

export type Vars = Record<string, string | number>;

/**
 * Fills in `{name}` placeholders. A plural message picks its form by
 * `vars.count` with the language's plural rules; numbers are written the
 * language's way.
 */
export function formatMessage(lang: string, message: Message, vars: Vars = {}): string {
  let text: string;
  if (typeof message === "string") text = message;
  else {
    const count = Number(vars.count ?? 0);
    const rule = new Intl.PluralRules(lang).select(count);
    // An exact `zero` form is used for 0 even where the rules say `other`.
    text = (count === 0 ? message.zero : undefined) ?? message[rule] ?? message.other;
  }
  return text.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    if (value === undefined) return match;
    return typeof value === "number" ? new Intl.NumberFormat(lang).format(value) : value;
  });
}

/** `t("noResultsFor", { query })` for one language. */
export type Translate = (key: MessageKey, vars?: Vars) => string;

export function createTranslator(lang: string, messages: Messages = getMessages(lang)): Translate {
  return (key, vars) => formatMessage(lang, messages[key], vars);
}
