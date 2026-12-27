import type { en } from "./en";

/** A plural message: the form for each `Intl.PluralRules` category. `other` is required. */
export type PluralMessage = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | PluralMessage;

export type MessageKey = keyof typeof en;
export type Messages = { [K in MessageKey]: (typeof en)[K] extends string ? string : PluralMessage };

/** A language's messages. Keys it leaves out are shown in English. */
export type Translation = Partial<Messages>;
