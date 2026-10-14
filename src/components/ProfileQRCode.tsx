import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import jsPDF from "jspdf";
import { Button } from "@/components/ui/button";
import { Download, QrCode } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface Props {
  url: string;
  name: string;
  subtitle?: string;
  size?: number;
}

/**
 * Renders a QR code for the given URL and offers a "Download vCard PDF" button.
 * The PDF contains the QR + visible identity, sized like a business card (85×55 mm).
 */
export function ProfileQRCode({ url, name, subtitle, size = 160 }: Props) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, url, {
      width: size,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    });
    QRCode.toDataURL(url, { width: 600, margin: 1 }).then(setDataUrl);
  }, [url, size]);

  const downloadPdf = () => {
    if (!dataUrl) return;
    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: [85, 55],
    });
    pdf.setFontSize(11);
    pdf.text(name, 5, 10);
    if (subtitle) {
      pdf.setFontSize(8);
      pdf.setTextColor(120);
      pdf.text(subtitle, 5, 16);
      pdf.setTextColor(0);
    }
    pdf.addImage(dataUrl, "PNG", 50, 5, 30, 30);
    pdf.setFontSize(6);
    pdf.text(url, 5, 50, { maxWidth: 75 });
    pdf.save(`${name.replace(/\s+/g, "-")}.pdf`);
  };

  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <QrCode className="h-4 w-4" /> {t("qr_business_card")}
      </div>
      <canvas ref={canvasRef} className="rounded" />
      <Button
        size="sm"
        variant="outline"
        onClick={downloadPdf}
        disabled={!dataUrl}
      >
        <Download className="me-2 h-4 w-4" /> {t("download_pdf")}
      </Button>
    </div>
  );
}
