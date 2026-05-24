import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
  placeholder = "Choisir un patient...",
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
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const qc = useQueryClient();

  const { data: patients = [] } = useQuery({
    queryKey: ["patients-picker", doctorId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patients")
        .select("id, full_name, phone")
        .eq("doctor_id", doctorId)
        .order("full_name", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as PatientRow[];
    },
    enabled: !!doctorId,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        (p.phone ?? "").toLowerCase().includes(q),
    );
  }, [patients, search]);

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
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Rechercher (nom, téléphone)..."
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>
                <div className="px-2 py-3 text-sm text-muted-foreground">
                  Aucun patient trouvé.
                </div>
              </CommandEmpty>
              {filtered.length > 0 && (
                <CommandGroup heading="Patients existants">
                  {filtered.slice(0, 50).map((p) => (
                    <CommandItem
                      key={p.id}
                      value={p.id}
                      onSelect={() => selectPatient(p)}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4",
                          value.id === p.id ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <div className="flex flex-col">
                        <span>{p.full_name}</span>
                        {p.phone && (
                          <span className="text-xs text-muted-foreground">
                            {p.phone}
                          </span>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {(allowFreeText || allowCreate) && (
                <>
                  <CommandSeparator />
                  <CommandGroup>
                    {allowFreeText && search.trim() && (
                      <CommandItem onSelect={useFreeText}>
                        <Plus className="mr-2 h-4 w-4" />
                        Utiliser « {search.trim()} »
                      </CommandItem>
                    )}
                    {allowCreate && (
                      <CommandItem
                        onSelect={() => {
                          setOpen(false);
                          setCreateOpen(true);
                        }}
                      >
                        <UserPlus className="mr-2 h-4 w-4" />
                        Nouveau patient...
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
