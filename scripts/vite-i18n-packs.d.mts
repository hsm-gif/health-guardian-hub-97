import type { Plugin } from "vite";
export function i18nPacks(): Plugin;
export function computePacks(): Promise<Record<"ar" | "fr" | "en" | "ber", Record<string, string>>>;
export function computeDicts(): Promise<Record<"ar" | "fr" | "en" | "ber", Record<string, string>>>;
