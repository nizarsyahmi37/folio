"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createTranslator, getMessages, type Messages, type Translate } from "@/lib/i18n/messages";

export type I18nValue = {
  /** The page's language, e.g. `fr`. */
  lang: string;
  dir: "ltr" | "rtl";
  /** Where this language's docs start: `/docs` or `/fr/docs`. */
  docsHref: string;
  messages: Messages;
};

const I18nContext = createContext<I18nValue>({
  lang: "en",
  dir: "ltr",
  docsHref: "/docs",
  messages: getMessages("en"),
});

/** The page's language and interface text, for client components. Set in the root layouts. */
export function I18nProvider({ value, children }: { value: I18nValue; children: ReactNode }) {
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}

/** `const t = useT(); t("search")`. */
export function useT(): Translate {
  const { lang, messages } = useI18n();
  return useMemo(() => createTranslator(lang, messages), [lang, messages]);
}
