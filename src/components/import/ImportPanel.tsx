import { useState } from "react";
import { Download, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmt, errorText, useI18n } from "@/lib/i18n";
import type { RowIssue } from "@/lib/import/table";

export type ParsedImport<R> = {
  rows: R[];
  issues: RowIssue[];
  missing: string[];
  ignored: string[];
};

/**
 * Import of a reference table from a spreadsheet export (P4): template,
 * file, summary of valid lines and of problems by line number, preview,
 * then writing. Nothing is written before the user confirms, and lines with
 * a problem are never written.
 */
export function ImportPanel<R>({
  title,
  description,
  templateName,
  template,
  parse,
  preview,
  onImport,
  extra,
}: {
  title: string;
  description: string;
  templateName: string;
  template: string;
  parse: (text: string) => ParsedImport<R>;
  preview: { label: string; value: (r: R) => string | number | null }[];
  onImport: (rows: R[], progress: (done: number) => void) => Promise<number>;
  /** Fields of the import itself (source version…), above the file. */
  extra?: React.ReactNode;
}) {
  const { t } = useI18n();
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedImport<R> | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);

  const downloadTemplate = () => {
    const blob = new Blob(["\uFEFF" + template], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = templateName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const readFile = async (file: File) => {
    setFileName(file.name);
    setDone(0);
    setParsed(parse(await file.text()));
  };

  const run = async () => {
    if (!parsed?.rows.length) return;
    setBusy(true);
    try {
      const written = await onImport(parsed.rows, setDone);
      toast.success(fmt(t("imp_done"), { n: written }));
      setParsed(null);
      setFileName(null);
    } catch (e) {
      toast.error(errorText(e, t, "imp_failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={downloadTemplate}>
            <Download className="me-2 h-4 w-4" />
            {t("imp_template")}
          </Button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
            <FileUp className="h-4 w-4" />
            {fileName ?? t("imp_choose_file")}
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readFile(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {extra}

        {parsed && (
          <div className="space-y-3">
            {parsed.missing.length > 0 ? (
              <p className="text-sm text-destructive">
                {fmt(t("imp_missing_columns"), { columns: parsed.missing.join(", ") })}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 text-sm">
                <Badge>{fmt(t("imp_valid_rows"), { n: parsed.rows.length })}</Badge>
                {parsed.issues.length > 0 && (
                  <Badge variant="destructive">
                    {fmt(t("imp_rejected_rows"), {
                      n: new Set(parsed.issues.map((i) => i.line)).size,
                    })}
                  </Badge>
                )}
                {parsed.ignored.length > 0 && (
                  <span className="text-muted-foreground">
                    {fmt(t("imp_ignored_columns"), { columns: parsed.ignored.join(", ") })}
                  </span>
                )}
              </div>
            )}

            {parsed.issues.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-md border p-2 text-xs">
                {parsed.issues.slice(0, 200).map((i, n) => (
                  <div key={n}>
                    {fmt(t("imp_line"), { n: i.line })} : {fmt(t(i.key), i.params ?? {})}
                  </div>
                ))}
              </div>
            )}

            {parsed.rows.length > 0 && (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      {preview.map((c) => (
                        <th key={c.label} className="px-2 py-1 text-start font-medium">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.slice(0, 10).map((r, i) => (
                      <tr key={i} className="border-t">
                        {preview.map((c) => (
                          <td key={c.label} className="px-2 py-1">
                            {c.value(r) ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center gap-3">
              <Button onClick={() => void run()} disabled={busy || !parsed.rows.length}>
                {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                {fmt(t("imp_import_rows"), { n: parsed.rows.length })}
              </Button>
              {busy && (
                <span className="text-sm text-muted-foreground">
                  {fmt(t("imp_progress"), { done, total: parsed.rows.length })}
                </span>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
