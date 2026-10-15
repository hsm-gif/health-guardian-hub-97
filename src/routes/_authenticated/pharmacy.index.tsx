import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, Loader2, Pill, ScanLine } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { prescriptionCodeFrom } from "@/lib/prescription-code";

// Pharmacy (É5 / 3.5): scan the QR code of an ordonnance (camera, USB scanner
// or pasted link), then the history of the pharmacist's own dispensings.
export const Route = createFileRoute("/_authenticated/pharmacy/")({
  component: PharmacyPage,
});

type BarcodeDetectorLike = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

function PharmacyPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasCamera =
    typeof window !== "undefined" &&
    "BarcodeDetector" in window &&
    !!navigator.mediaDevices?.getUserMedia;

  const open = (raw: string) => {
    const token = prescriptionCodeFrom(raw);
    if (!token) return setError(true);
    setError(false);
    navigate({ to: "/pharmacy/rx/$token", params: { token } });
  };

  // Camera scan with the browser's BarcodeDetector (Chrome, Edge, Android).
  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const Detector = (
          window as unknown as { BarcodeDetector: new (o: object) => BarcodeDetectorLike }
        ).BarcodeDetector;
        const detector = new Detector({ formats: ["qr_code"] });
        while (!stop && videoRef.current) {
          const found = await detector.detect(videoRef.current).catch(() => []);
          if (found[0]?.rawValue) {
            stop = true;
            open(found[0].rawValue);
            break;
          }
          await new Promise((r) => setTimeout(r, 300));
        }
      } catch {
        setScanning(false);
        setError(true);
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  const { data: history, isLoading } = useQuery({
    queryKey: ["my-dispensations"],
    queryFn: async () => {
      const { data, error: e } = await supabase
        .from("my_dispensations")
        .select("*")
        .order("dispensed_at", { ascending: false })
        .limit(100);
      if (e) throw e;
      return data ?? [];
    },
  });

  return (
    <div className="container mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <Pill className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("nav_pharmacy")}</h1>
          <p className="text-sm text-muted-foreground">{t("pharma_intro")}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ScanLine className="h-5 w-5 text-primary" /> {t("pharma_scan_title")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              open(code);
            }}
          >
            <Input
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t("pharma_code_ph")}
              aria-label={t("pharma_code_ph")}
            />
            <Button type="submit">{t("pharma_open")}</Button>
          </form>
          {error && <p className="text-sm text-destructive">{t("pharma_code_invalid")}</p>}
          {hasCamera &&
            (scanning ? (
              <div className="space-y-2">
                <video ref={videoRef} className="w-full rounded-md bg-black" muted playsInline />
                <Button variant="outline" onClick={() => setScanning(false)}>
                  {t("cancel")}
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setScanning(true)}>
                <Camera className="h-4 w-4" /> {t("pharma_scan_camera")}
              </Button>
            ))}
          <p className="text-xs text-muted-foreground">{t("pharma_scan_hint")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("pharma_history")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : !history?.length ? (
            <p className="text-sm text-muted-foreground">{t("pharma_history_none")}</p>
          ) : (
            history.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {h.medication} <span className="text-muted-foreground">· {h.patient_name}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {h.doctor_name} · {h.dispensed_at ? formatDateTime(h.dispensed_at, lang) : ""}
                    {h.note ? ` · ${h.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">
                    {h.status === "partial" ? t("rx_partially_dispensed") : t("rx_dispensed")}
                  </Badge>
                  {h.qr_token && (
                    <Link
                      to="/pharmacy/rx/$token"
                      params={{ token: h.qr_token }}
                      className="text-xs text-primary hover:underline"
                    >
                      {t("pharma_open")}
                    </Link>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
