import { useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { TubeDot } from "@/components/lab/TubeDot";
import { useI18n } from "@/lib/i18n";
import { LAB_SECTIONS } from "@/lib/lab/catalog-defaults";
import { catalogOrder, type PanelWithTests, type TestSelection } from "@/lib/lab/catalog-import";
import { testName } from "@/lib/lab/names";
import type { LabTest } from "@/lib/lab/types";

/**
 * Choice of the tests of a new sample (L11): panels first (NFS, ionogramme,
 * EPS…), then single parameters by family, with a search on code and names.
 */
export function TestPicker({
  catalog,
  panels,
  value,
  onChange,
}: {
  catalog: LabTest[];
  panels: PanelWithTests[];
  value: TestSelection;
  onChange: (v: TestSelection) => void;
}) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState("");
  const match = (x: {
    code: string;
    name_fr: string;
    name_ar: string | null;
    name_en: string | null;
  }) => {
    const f = q.trim().toLowerCase();
    return (
      !f ||
      [x.code, x.name_fr, x.name_ar ?? "", x.name_en ?? ""].some((v) => v.toLowerCase().includes(f))
    );
  };
  const inPanel = useMemo(
    () => new Set(panels.filter((p) => value.panels.includes(p.id)).flatMap((p) => p.tests)),
    [panels, value.panels],
  );
  const shownPanels = panels.filter((p) => p.active && match(p));
  const shownTests = catalog.filter(match).sort(catalogOrder<LabTest>(LAB_SECTIONS));

  return (
    <div className="space-y-2">
      <Input
        placeholder={t("lis_tests_search")}
        aria-label={t("lis_tests_search")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="max-h-72 space-y-3 overflow-y-auto rounded-md border p-2">
        {shownPanels.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-semibold text-muted-foreground">{t("panel_title")}</p>
            <div className="grid gap-1 sm:grid-cols-2">
              {shownPanels.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={value.panels.includes(p.id)}
                    onCheckedChange={(v) =>
                      onChange({
                        ...value,
                        panels: v
                          ? [...value.panels, p.id]
                          : value.panels.filter((id) => id !== p.id),
                      })
                    }
                  />
                  <span>
                    {testName(p, lang)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      ({p.tests.length})
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
        {LAB_SECTIONS.filter((sec) => shownTests.some((x) => x.section === sec)).map((sec) => (
          <div key={sec}>
            <p className="mb-1 text-xs font-semibold text-muted-foreground">
              {t(`lis_section_${sec}`)}
            </p>
            <div className="grid gap-1 sm:grid-cols-2">
              {shownTests
                .filter((x) => x.section === sec)
                .map((x) => (
                  <label key={x.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={inPanel.has(x.id) || value.tests.includes(x.id)}
                      disabled={inPanel.has(x.id)}
                      onCheckedChange={(v) =>
                        onChange({
                          ...value,
                          tests: v
                            ? [...value.tests, x.id]
                            : value.tests.filter((id) => id !== x.id),
                        })
                      }
                    />
                    <TubeDot type={x.tube_type} />
                    <span>{testName(x, lang)}</span>
                  </label>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
