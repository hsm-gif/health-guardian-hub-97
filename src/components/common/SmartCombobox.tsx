import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Plus, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { useI18n, fmt, errorText } from "@/lib/i18n";

export type SmartOption = {
  value: string;
  label?: string;
  hint?: string;
};

export function SmartCombobox({
  value,
  onChange,
  options,
  placeholder: placeholderProp,
  searchPlaceholder: searchPlaceholderProp,
  allowFreeText = true,
  onCreate,
  createLabel: createLabelProp,
  loading,
  disabled,
  className,
  onSearchChange,
  filterOptions = true,
}: {
  value: string;
  onChange: (v: string) => void;
  options: SmartOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  allowFreeText?: boolean;
  onCreate?: (v: string) => Promise<void> | void;
  createLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  /** The typed text, for a list searched on the server. */
  onSearchChange?: (q: string) => void;
  /** False when the options already come filtered (server search). */
  filterOptions?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const placeholder = placeholderProp ?? t("common_choose_ellipsis");
  const searchPlaceholder = searchPlaceholderProp ?? t("common_search_ellipsis");
  const createLabel = createLabelProp ?? t("common_add");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !filterOptions) return options;
    return options.filter(
      (o) =>
        o.value.toLowerCase().includes(q) ||
        (o.label ?? "").toLowerCase().includes(q) ||
        (o.hint ?? "").toLowerCase().includes(q),
    );
  }, [options, search, filterOptions]);

  const normalize = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/\s+/g, " ");

  const duplicateOption = useMemo(() => {
    const q = normalize(search);
    if (!q) return null;
    return options.find((o) => normalize(o.value) === q || normalize(o.label ?? "") === q) ?? null;
  }, [options, search]);

  const exactMatch = !!duplicateOption;

  const select = (v: string) => {
    onChange(v);
    setOpen(false);
    setSearch("");
  };

  const handleCreate = async () => {
    const v = search.trim();
    if (!v) return;
    if (duplicateOption) {
      toast.error(
        `« ${v} » existe déjà${
          duplicateOption.value !== v
            ? ` (sous « ${duplicateOption.label ?? duplicateOption.value} »)`
            : ""
        }. Sélection automatique.`,
      );
      select(duplicateOption.value);
      return;
    }
    setCreating(true);
    try {
      if (onCreate) await onCreate(v);
      onChange(v);
      setOpen(false);
      setSearch("");
    } catch (e) {
      toast.error(errorText(e, t, "combo_add_failed"));
    } finally {
      setCreating(false);
    }
  };

  const handleFreeText = () => {
    const v = search.trim();
    if (!v) return;
    if (duplicateOption) {
      toast.error(fmt(t("combo_exists"), { value: v }));
      select(duplicateOption.value);
      return;
    }
    onChange(v);
    setOpen(false);
    setSearch("");
  };

  const selected = options.find((o) => o.value === value);
  const display = selected?.label || value || placeholder;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          disabled={disabled}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">{display}</span>
          <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={searchPlaceholder}
            value={search}
            onValueChange={(v) => {
              setSearch(v);
              onSearchChange?.(v);
            }}
          />
          <CommandList>
            <CommandEmpty>
              <div className="px-2 py-3 text-sm text-muted-foreground">
                {loading ? t("loading") : t("combo_no_results")}
              </div>
            </CommandEmpty>
            {filtered.length > 0 && (
              <CommandGroup>
                {filtered.slice(0, 100).map((o) => (
                  <CommandItem key={o.value} value={o.value} onSelect={() => select(o.value)}>
                    <Check
                      className={cn(
                        "me-2 h-4 w-4",
                        value === o.value ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <div className="flex flex-col">
                      <span>{o.label ?? o.value}</span>
                      {o.hint && <span className="text-xs text-muted-foreground">{o.hint}</span>}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {search.trim() && duplicateOption && (
              <>
                <CommandSeparator />
                <div className="flex items-start gap-2 px-3 py-2 text-xs text-muted-foreground">
                  <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-warning-ink" />
                  <span>
                    {fmt(t("ui_duplicate_of"), {
                      v: search.trim(),
                      other: duplicateOption.label ?? duplicateOption.value,
                    })}
                  </span>
                </div>
              </>
            )}
            {search.trim() && !exactMatch && (onCreate || allowFreeText) && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  {onCreate ? (
                    <CommandItem
                      onSelect={handleCreate}
                      disabled={creating}
                      value={`__create__${search}`}
                    >
                      {creating ? (
                        <Loader2 className="me-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="me-2 h-4 w-4" />
                      )}
                      {createLabel} « {search.trim()} »
                    </CommandItem>
                  ) : (
                    allowFreeText && (
                      <CommandItem onSelect={handleFreeText} value={`__free__${search}`}>
                        <Plus className="me-2 h-4 w-4" />
                        {fmt(t("ui_use_value"), { v: search.trim() })}
                      </CommandItem>
                    )
                  )}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
