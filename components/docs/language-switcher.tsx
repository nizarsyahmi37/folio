"use client";

import { Check, Languages } from "lucide-react";
import { usePathname } from "next/navigation";
import { useI18n, useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLinkItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { docsBase, LANGUAGE_COOKIE, splitLanguage, switchLanguage } from "@/lib/i18n";

export type SwitcherLanguage = {
  code: string;
  /** The language's own name, e.g. "Français". */
  name: string;
  /** Docs paths (`/docs/a`) that have no page in this language; these link to its docs home. */
  missing: string[];
};

function remember(lang: string) {
  // The proxy reads this so the choice sticks on unprefixed /docs links.
  document.cookie = `${LANGUAGE_COOKIE}=${encodeURIComponent(lang)}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Header menu that opens the current page in another language. Each item
 * is a plain link (other languages have their own root layout, so it is a
 * full page load) and is marked with its language for screen readers.
 */
export function LanguageSwitcher({ languages }: { languages: SwitcherLanguage[] }) {
  const pathname = usePathname();
  const { lang } = useI18n();
  const t = useT();
  if (languages.length < 2) return null;
  const { path } = splitLanguage(pathname);
  const current = languages.find((l) => l.code === lang);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="sm" aria-label={`${t("chooseLanguage")}: ${current?.name ?? lang}`}>
            <Languages aria-hidden />
            <span className="hidden uppercase sm:inline" aria-hidden>
              {lang.split("-")[0]}
            </span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        {languages.map((language) => {
          const active = language.code === lang;
          const href = language.missing.includes(path) ? docsBase(language.code) : switchLanguage(pathname, language.code);
          return (
            <DropdownMenuLinkItem
              key={language.code}
              href={href}
              lang={language.code}
              hrefLang={language.code}
              aria-current={active ? "page" : undefined}
              onClick={() => remember(language.code)}
              className="justify-between gap-4"
            >
              {language.name}
              {active ? <Check aria-hidden /> : null}
            </DropdownMenuLinkItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
