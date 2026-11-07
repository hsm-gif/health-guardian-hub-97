import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CircleHelp, Search, User } from "lucide-react";
import { Command as CommandPrimitive } from "cmdk";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { getNavSections } from "@/lib/navigation";
import { isPaletteShortcut, paletteEntries, patientSearchPattern } from "@/lib/command-palette";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";

// É7 / 4.5 — Search (Ctrl/⌘ K): pages of the role's menu, the doctor's
// patients (Row Level Security limits the results to his own and shared
// records) and the help centre.
export function CommandPalette() {
  const { t } = useI18n();
  const { roles, isDoctor } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const entries = useMemo(() => paletteEntries(getNavSections(roles)), [roles]);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isPaletteShortcut(e)) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pattern = patientSearchPattern(query);
  const { data: patients = [] } = useQuery({
    queryKey: ["palette-patients", pattern],
    enabled: open && isDoctor && pattern !== null,
    staleTime: 30_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("patients")
        .select("id, full_name, phone")
        .ilike("full_name", pattern!)
        .order("full_name")
        .limit(8);
      return data ?? [];
    },
  });

  const go = (fn: () => void) => {
    setOpen(false);
    setQuery("");
    fn();
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="gap-2 px-2 text-muted-foreground"
        onClick={() => setOpen(true)}
        aria-keyshortcuts="Control+K Meta+K"
      >
        <Search className="h-5 w-5" aria-hidden="true" />
        {/* Name = "Search" + the visible shortcut (WCAG 2.5.3, label in name). */}
        <span className="sr-only">{t("cmdk_open")}</span>
        <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] lg:inline">
          {isMac ? "⌘" : "Ctrl"} K
        </kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0">
          <DialogTitle className="sr-only">{t("cmdk_open")}</DialogTitle>
          <DialogDescription className="sr-only">{t("cmdk_hint")}</DialogDescription>
          <Command className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5">
            <div className="flex items-center border-b px-3" cmdk-input-wrapper="">
              <Search className="me-2 h-4 w-4 shrink-0 opacity-50" />
              <CommandPrimitive.Input
                value={query}
                onValueChange={setQuery}
                placeholder={t("cmdk_placeholder")}
                className="flex h-12 w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <CommandList className="max-h-[60vh]">
              <CommandEmpty>{t("cmdk_empty")}</CommandEmpty>
              {patients.length > 0 && (
                <CommandGroup heading={t("nav_patients")}>
                  {patients.map((p) => (
                    <CommandItem
                      key={p.id}
                      value={`patient ${p.full_name} ${p.phone ?? ""} ${query}`}
                      onSelect={() =>
                        go(() => navigate({ to: "/patients/$id", params: { id: p.id } }))
                      }
                    >
                      <User className="me-2 h-4 w-4" />
                      <span>{p.full_name}</span>
                      {p.phone && <CommandShortcut dir="ltr">{p.phone}</CommandShortcut>}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              <CommandGroup heading={t("cmdk_pages")}>
                {entries.map((e) => (
                  <CommandItem
                    key={e.key}
                    value={`${t(e.label)} ${t(e.section)}`}
                    onSelect={() => go(() => navigate({ to: e.to, search: e.search as never }))}
                  >
                    <e.icon className="me-2 h-4 w-4" />
                    <span>{t(e.label)}</span>
                    <CommandShortcut>{t(e.section)}</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
              {query.trim().length >= 2 && (
                <CommandGroup heading={t("help_open")}>
                  <CommandItem
                    value={`help ${query}`}
                    onSelect={() =>
                      go(() => navigate({ to: "/aide", search: { q: query.trim() } as never }))
                    }
                  >
                    <CircleHelp className="me-2 h-4 w-4" />
                    <span>{t("cmdk_search_help").replace("{q}", query.trim())}</span>
                  </CommandItem>
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
