import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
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
import { PatientFormDialog } from "./PatientFormDialog";
import { useI18n, fmt } from "@/lib/i18n";
import { filterText, SEARCH_PAGE } from "@/lib/search-filter";

export type PatientPickerValue = {
  id?: string | null;
  name: string;
  phone?: string | null;
};

type PatientRow = {
  id: string;
  full_name: string;
  phone: string | null;
};

export function PatientPicker({
  doctorId,
  value,
  onChange,
  allowFreeText = true,
  allowCreate = true,
  placeholder: placeholderProp,
  disabled,
}: {
  doctorId: string;
  value: PatientPickerValue;
  onChange: (v: PatientPickerValue) => void;
  allowFreeText?: boolean;
  allowCreate?: boolean;
  placeholder?: string;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const placeholder = placeholderProp ?? t("picker_choose");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const qc = useQueryClient();

  // Searched on the server (P5 / A3): a list read in one go stopped at 500
  // patients, and the others could not be found. Typing waits 250 ms.
  const [term, setTerm] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setTerm(filterText(search)), 250);
    return () => clearTimeout(id);
  }, [search]);

  const { data: filtered = [] } = useQuery({
    queryKey: ["patients-picker", doctorId, term],
    queryFn: async () => {
      let q = supabase
        .from("patients")
        .select("id, full_name, phone")
        .eq("doctor_id", doctorId)
        .order("full_name", { ascending: true })
        .limit(SEARCH_PAGE);
      if (term) q = q.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as PatientRow[];
    },
    enabled: !!doctorId,
  });
  const more = !term && filtered.length === SEARCH_PAGE;

  const selectPatient = (p: PatientRow) => {
    onChange({ id: p.id, name: p.full_name, phone: p.phone });
    setOpen(false);
    setSearch("");
  };

  const useFreeText = () => {
    const name = search.trim();
    if (!name) return;
    onChange({ id: null, name, phone: value.phone ?? null });
    setOpen(false);
    setSearch("");
  };

  const display = value.name || placeholder;

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            disabled={disabled}
            className={cn(
              "w-full justify-between font-normal",
              !value.name && "text-muted-foreground",
            )}
          >
            <span className="truncate">{display}</span>
            <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={t("picker_search")}
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>
                <div className="px-2 py-3 text-sm text-muted-foreground">{t("picker_none")}</div>
              </CommandEmpty>
              {filtered.length > 0 && (
                <CommandGroup heading={t("picker_existing")}>
                  {filtered.map((p) => (
                    <CommandItem key={p.id} value={p.id} onSelect={() => selectPatient(p)}>
                      <Check
                        className={cn(
                          "me-2 h-4 w-4",
                          value.id === p.id ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <div className="flex flex-col">
                        <span>{p.full_name}</span>
                        {p.phone && (
                          <span className="text-xs text-muted-foreground">{p.phone}</span>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {more && (
                <div className="px-3 py-2 text-xs text-muted-foreground">
                  {t("picker_type_to_search")}
                </div>
              )}
              {(allowFreeText || allowCreate) && (
                <>
                  <CommandSeparator />
                  <CommandGroup>
                    {allowFreeText && search.trim() && (
                      <CommandItem onSelect={useFreeText}>
                        <Plus className="me-2 h-4 w-4" />
                        {fmt(t("ui_use_value"), { v: search.trim() })}
                      </CommandItem>
                    )}
                    {allowCreate && (
                      <CommandItem
                        onSelect={() => {
                          setOpen(false);
                          setCreateOpen(true);
                        }}
                      >
                        <UserPlus className="me-2 h-4 w-4" />
                        {t("picker_new")}
                      </CommandItem>
                    )}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {allowCreate && (
        <PatientFormDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          doctorId={doctorId}
          onSaved={async () => {
            // Refetch and auto-select the most recent patient created.
            const { data } = await supabase
              .from("patients")
              .select("id, full_name, phone")
              .eq("doctor_id", doctorId)
              .order("created_at", { ascending: false })
              .limit(1);
            qc.invalidateQueries({ queryKey: ["patients-picker", doctorId] });
            const p = data?.[0] as PatientRow | undefined;
            if (p) onChange({ id: p.id, name: p.full_name, phone: p.phone });
          }}
        />
      )}
    </>
  );
}
