import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Upload, FileIcon, Trash2, Download, ImageIcon, FileText } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

const MAX_SIZE = 10 * 1024 * 1024;

export function FilesTab({
  patientId,
  doctorId,
  readOnly = false,
}: {
  patientId: string;
  doctorId: string;
  /** Record shared by another doctor: read only. */
  readOnly?: boolean;
}) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const { data = [] } = useQuery({
    queryKey: ["files", patientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("medical_files")
        .select("*")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    for (const file of Array.from(files)) {
      if (file.size > MAX_SIZE) {
        toast.error(`${file.name}: ${t("file_too_large")}`);
        continue;
      }
      const path = `${doctorId}/${patientId}/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage
        .from("medical-files")
        .upload(path, file, { contentType: file.type });
      if (upErr) {
        toast.error(`${file.name}: ${upErr.message}`);
        continue;
      }
      const { error: dbErr } = await supabase.from("medical_files").insert({
        patient_id: patientId,
        doctor_id: doctorId,
        file_name: file.name,
        storage_path: path,
        mime_type: file.type,
        size_bytes: file.size,
      });
      if (dbErr) {
        toast.error(dbErr.message);
        await supabase.storage.from("medical-files").remove([path]);
      }
    }
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
    qc.invalidateQueries({ queryKey: ["files", patientId] });
    toast.success(t("saved"));
  };

  const handleDownload = async (path: string, name: string) => {
    const { data, error } = await supabase.storage.from("medical-files").createSignedUrl(path, 60);
    if (error || !data) {
      toast.error(t("error"));
      return;
    }
    const a = document.createElement("a");
    a.href = data.signedUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDelete = async (id: string, path: string) => {
    if (!confirm(t("confirm_delete"))) return;
    await supabase.storage.from("medical-files").remove([path]);
    const { error } = await supabase.from("medical_files").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["files", patientId] });
  };

  const formatSize = (b: number) => {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  };

  const fileIcon = (mime?: string | null) => {
    if (mime?.startsWith("image/")) return <ImageIcon className="h-5 w-5" />;
    if (mime === "application/pdf") return <FileText className="h-5 w-5" />;
    return <FileIcon className="h-5 w-5" />;
  };

  return (
    <div className="space-y-3 mt-4">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,.xls,.xlsx"
        className="hidden"
        onChange={(e) => handleUpload(e.target.files)}
      />
      {!readOnly && (
        <Card
          className="p-6 border-2 border-dashed cursor-pointer hover:border-primary transition"
          onClick={() => inputRef.current?.click()}
        >
          <div className="text-center">
            <Upload className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-sm">{uploading ? t("loading") : t("drop_files_here")}</p>
            <p className="text-xs text-muted-foreground mt-1">{t("files_types")}</p>
          </div>
        </Card>
      )}

      {data.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-4">{t("no_files")}</p>
      ) : (
        <div className="space-y-2">
          {data.map((f) => (
            <Card key={f.id} className="p-3 flex items-center gap-3">
              <div className="text-primary">{fileIcon(f.mime_type)}</div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{f.file_name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatSize(f.size_bytes ?? 0)} · {formatDate(f.created_at, lang)}
                </p>
              </div>
              <Button
                aria-label={t("download")}
                variant="ghost"
                size="icon"
                onClick={() => handleDownload(f.storage_path, f.file_name)}
              >
                <Download className="h-4 w-4" />
              </Button>
              {!readOnly && (
                <Button
                  aria-label={t("delete")}
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(f.id, f.storage_path)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
