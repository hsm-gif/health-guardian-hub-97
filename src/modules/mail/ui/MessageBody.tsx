import { useEffect, useMemo, useRef, useState } from "react";
import { ImageOff } from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import type { Message } from "../contract/types";
import { sanitizeMailHtml } from "./mail-html";

const FRAME_CSS = `body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;font-size:14px;line-height:1.5;color:#111;background:#fff;overflow-wrap:anywhere}
img{max-width:100%;height:auto}table{max-width:100%}blockquote{margin:0 0 0 .5em;padding-inline-start:.75em;border-inline-start:3px solid #ccc;color:#555}
a{color:#1d4e89}pre{white-space:pre-wrap}`;

/**
 * Body of a received message. HTML is sanitised and shown in a frame without
 * scripts; text keeps its line breaks. Remote images wait for the reader.
 */
export function MessageBody({ message }: { message: Message }) {
  const { t } = useI18n();
  const [remote, setRemote] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(160);

  const safe = useMemo(
    () => (message.html ? sanitizeMailHtml(message.html, { remoteImages: remote }) : null),
    [message.html, remote],
  );

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    // Same origin without scripts: the parent measures the content to size the frame.
    const fit = () => {
      const h = el.contentDocument?.documentElement.scrollHeight;
      if (h) setHeight(Math.min(Math.max(h + 8, 80), 4000));
    };
    el.addEventListener("load", fit);
    return () => el.removeEventListener("load", fit);
  }, [safe]);

  if (!safe)
    return (
      <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">
        {message.text ?? ""}
      </pre>
    );

  return (
    <div className="space-y-2">
      {safe.blockedImages > 0 && !remote && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs">
          <ImageOff className="h-3.5 w-3.5" aria-hidden="true" />
          {fmt(t("mail_images_blocked"), { n: safe.blockedImages })}
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            onClick={() => setRemote(true)}
          >
            {t("mail_images_show")}
          </Button>
        </div>
      )}
      <iframe
        ref={frame}
        title={message.subject || t("mail_no_subject")}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={`<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>${FRAME_CSS}</style></head><body>${safe.html}</body></html>`}
        className="w-full rounded-md border bg-white"
        style={{ height }}
      />
    </div>
  );
}
