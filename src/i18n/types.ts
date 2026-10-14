/**
 * A translation module for one area of the app. French is the canonical
 * language: English and Tamazight fall back to it, Arabic does not, so every
 * key must exist in `fr` and `ar` (checked by tests/unit/i18n.test.mjs).
 */
export type DictModule = {
  fr: Record<string, string>;
  ar: Record<string, string>;
  en: Record<string, string>;
  ber?: Record<string, string>;
};
