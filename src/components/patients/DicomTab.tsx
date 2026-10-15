import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Upload, Download, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import {
  registerDicomInstance,
  listPatientDicomStudies,
  listStudyInstances,
  getDicomSignedUrl,
} from "@/lib/dicom.functions";
import { useI18n, fmt } from "@/lib/i18n";

export function DicomTab({
  patientId,
  doctorId,
  readOnly = false,
}: {
  patientId: string;
  doctorId: string;
  /** Record shared by another doctor: read only. */
  readOnly?: boolean;
}) {
  const { t } = useI18n();
  const fetchStudies = useServerFn(listPatientDicomStudies);
  const { data: studies, refetch } = useQuery({
    queryKey: ["dicom-studies", patientId],
    queryFn: () => fetchStudies({ data: { patientId } }),
  });
  const [openStudyId, setOpenStudyId] = useState<string | null>(null);

  return (
    <div className="space-y-4 pt-2">
      {!readOnly && (
        <UploadDicom patientId={patientId} doctorId={doctorId} onDone={() => refetch()} />
      )}

      {!studies?.items?.length && (
        <p className="text-muted-foreground text-sm">{t("dicom_none")}</p>
      )}

      <div className="space-y-3">
        {studies?.items?.map((s: any) => (
          <Card key={s.id} className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">{s.description || t("dicom_study")}</p>
                <p className="text-xs text-muted-foreground">
                  {s.study_date ?? t("dicom_unknown_date")} • {s.modality ?? "?"} •{" "}
                  {s.instances_count} instance(s)
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setOpenStudyId(openStudyId === s.id ? null : s.id)}
              >
                {openStudyId === s.id ? t("common_close") : t("common_open")}
              </Button>
            </div>
            {openStudyId === s.id && <StudyInstances studyId={s.id} patientId={patientId} />}
          </Card>
        ))}
      </div>
    </div>
  );
}

function UploadDicom({
  patientId,
  doctorId,
  onDone,
}: {
  patientId: string;
  doctorId: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [meta, setMeta] = useState({
    studyUid: "",
    description: "",
    modality: "CR",
    studyDate: new Date().toISOString().slice(0, 10),
  });
  const registerFn = useServerFn(registerDicomInstance);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const studyUid =
        meta.studyUid || `study-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      for (const file of Array.from(files)) {
        const seriesUid = `series-${studyUid}-1`;
        const sopUid = `inst-${studyUid}-${file.name.replace(/[^\w.-]/g, "_")}`;
        const path = `${doctorId}/${patientId}/${studyUid}/${file.name}`;
        const { error: upErr } = await supabase.storage.from("dicom-files").upload(path, file, {
          upsert: true,
          contentType: "application/dicom",
        });
        if (upErr) throw upErr;
        await registerFn({
          data: {
            patientId,
            studyUid,
            studyDate: meta.studyDate,
            modality: meta.modality,
            description: meta.description || file.name,
            seriesUid,
            sopInstanceUid: sopUid,
            storagePath: path,
            frameCount: 1,
            sizeBytes: file.size,
          },
        });
      }
      toast.success(fmt(t("dicom_imported"), { n: files.length }));
      setMeta({ ...meta, studyUid: "" });
      onDone();
    } catch (e: any) {
      toast.error(e.message ?? t("dicom_upload_error"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <Card className="p-4 space-y-3">
      <h3 className="font-semibold flex items-center gap-2">
        <Upload className="h-4 w-4" /> {t("dicom_import")}
      </h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Input
          placeholder={t("description")}
          value={meta.description}
          onChange={(e) => setMeta({ ...meta, description: e.target.value })}
        />
        <Input
          placeholder={t("dicom_modality")}
          value={meta.modality}
          onChange={(e) => setMeta({ ...meta, modality: e.target.value })}
        />
        <Input
          type="date"
          value={meta.studyDate}
          onChange={(e) => setMeta({ ...meta, studyDate: e.target.value })}
        />
        <Input
          placeholder={t("dicom_uid")}
          value={meta.studyUid}
          onChange={(e) => setMeta({ ...meta, studyUid: e.target.value })}
        />
      </div>
      <Input
        ref={inputRef}
        type="file"
        multiple
        accept=".dcm,application/dicom"
        disabled={busy}
        onChange={(e) => handleFiles(e.target.files)}
      />
    </Card>
  );
}

function StudyInstances({ studyId, patientId }: { studyId: string; patientId: string }) {
  const fetchInst = useServerFn(listStudyInstances);
  const getUrl = useServerFn(getDicomSignedUrl);
  const { data } = useQuery({
    queryKey: ["dicom-instances", studyId],
    queryFn: () => fetchInst({ data: { studyId } }),
  });

  const open = async (path: string) => {
    try {
      const { url } = await getUrl({ data: { storagePath: path } });
      window.open(url, "_blank");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="mt-4 space-y-2 border-t pt-3">
      <p className="text-xs text-muted-foreground">
        Le viewer DICOM intégré (Cornerstone.js) sera ajouté dans une itération dédiée. En
        attendant, vous pouvez télécharger les fichiers .dcm pour visualisation locale.
      </p>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {data?.items?.map((i: any) => (
          <button
            key={i.id}
            onClick={() => open(i.storage_path)}
            className="flex items-center gap-2 p-2 border rounded hover:bg-accent text-start"
          >
            <ImageIcon className="h-4 w-4 text-muted-foreground" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-mono truncate">{i.sop_instance_uid}</p>
              {i.size_bytes && (
                <p className="text-[10px] text-muted-foreground">
                  {Math.round(i.size_bytes / 1024)} Ko
                </p>
              )}
            </div>
            <Download className="h-3 w-3" />
          </button>
        ))}
      </div>
    </div>
  );
}
