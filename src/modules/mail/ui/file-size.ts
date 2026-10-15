import { useI18n, fmt } from "@/lib/i18n";
import { localeFor } from "@/lib/format";

/** "12 Ko", "3,4 Mo", "1 Go" in the reader's language. */
export function useFileSize() {
  const { t, lang } = useI18n();
  const num = new Intl.NumberFormat(localeFor(lang), { maximumFractionDigits: 1 });
  return (bytes: number) =>
    bytes >= 1024 ** 3
      ? fmt(t("mail_size_gb"), { n: num.format(bytes / 1024 ** 3) })
      : bytes >= 1024 ** 2
        ? fmt(t("mail_size_mb"), { n: num.format(bytes / 1024 ** 2) })
        : fmt(t("mail_size_kb"), { n: num.format(Math.max(1, Math.ceil(bytes / 1024))) });
}
