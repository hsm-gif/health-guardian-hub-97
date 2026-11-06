import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { WILAYAS } from "@/lib/wilayas";

/** Select among the 69 Algerian wilayas; value is the 2-digit code. */
export function WilayaSelect({
  value,
  onChange,
  id,
  placeholder,
  allowAll = false,
  className,
}: {
  value: string | null | undefined;
  onChange: (code: string | null) => void;
  id?: string;
  placeholder?: string;
  /** Adds an "all wilayas" option (for filters); emits null. */
  allowAll?: boolean;
  className?: string;
}) {
  const { lang, t } = useI18n();
  const ar = lang === "ar";
  return (
    <Select
      value={value ?? (allowAll ? "all" : undefined)}
      onValueChange={(v) => onChange(v === "all" ? null : v)}
    >
      <SelectTrigger id={id} className={className}>
        <SelectValue placeholder={placeholder ?? t("wilaya_select")} />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {allowAll && <SelectItem value="all">{t("wilaya_all")}</SelectItem>}
        {WILAYAS.map((w) => (
          <SelectItem key={w.code} value={w.code}>
            <span className="num-ltr me-2 inline-block w-6 text-muted-foreground">{w.code}</span>
            {ar ? w.nameAr : w.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
