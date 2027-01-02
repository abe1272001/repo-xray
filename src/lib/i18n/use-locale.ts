"use client";

import { useCallback, useSyncExternalStore } from "react";
import { MESSAGES, type Locale, type UiMessages } from "@/lib/i18n/messages";

const LOCALE_STORAGE_KEY = "repo-xray:locale:v1";
const LOCALE_EVENT = "repo-xray:locale-change";

function detectBrowserLocale(): Locale {
  if (typeof navigator === "undefined") return "en";
  const lang = navigator.language?.toLowerCase() ?? "";
  return lang.startsWith("zh") ? "zh-TW" : "en";
}

function readClientLocale(): Locale {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === "en" || saved === "zh-TW") {
      return saved;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return detectBrowserLocale();
}

function subscribeLocale(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === LOCALE_STORAGE_KEY) {
      onStoreChange();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(LOCALE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(LOCALE_EVENT, onStoreChange);
  };
}

export function setAppLocale(next: Locale): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
  } catch {
    // Ignore storage access restrictions
  }
  window.dispatchEvent(new Event(LOCALE_EVENT));
}

export function useLocale(): {
  locale: Locale;
  t: UiMessages;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
} {
  const locale = useSyncExternalStore<Locale>(
    subscribeLocale,
    readClientLocale,
    () => "en"
  );

  const setLocale = useCallback((next: Locale) => {
    setAppLocale(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setAppLocale(locale === "zh-TW" ? "en" : "zh-TW");
  }, [locale]);

  return {
    locale,
    t: MESSAGES[locale],
    setLocale,
    toggleLocale,
  };
}
