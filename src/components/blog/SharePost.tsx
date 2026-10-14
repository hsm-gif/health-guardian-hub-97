import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Share2, Link as LinkIcon, Mail } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";

type Props = { url: string; title: string; text?: string };

export function SharePost({ url, title, text }: Props) {
  const { t } = useI18n();
  const shareText = text ?? title;

  const handleNative = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text: shareText, url });
        return true;
      } catch {
        /* user canceled — fall through to popover */
      }
    }
    return false;
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("link_copied"));
    } catch {
      toast.error(t("share_copy_failed"));
    }
  };

  const links: { label: string; href: string; icon: React.ReactNode }[] = [
    {
      label: "X (Twitter)",
      icon: <XIcon />,
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(url)}`,
    },
    {
      label: "Facebook",
      icon: <FacebookIcon />,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    },
    {
      label: "LinkedIn",
      icon: <LinkedInIcon />,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    },
    {
      label: "WhatsApp",
      icon: <WhatsAppIcon />,
      href: `https://wa.me/?text=${encodeURIComponent(`${shareText} ${url}`)}`,
    },
    {
      label: "Telegram",
      icon: <TelegramIcon />,
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(shareText)}`,
    },
    {
      label: t("common_email"),
      icon: <Mail className="h-4 w-4" />,
      href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${shareText}\n\n${url}`)}`,
    },
  ];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 rounded-full"
          onClick={async (e) => {
            const used = await handleNative();
            if (used) e.preventDefault();
          }}
          aria-label={t("share_label")}
        >
          <Share2 className="h-4 w-4" />
          <span>{t("share_label")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2">
        <button
          type="button"
          onClick={copy}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent"
        >
          <LinkIcon className="h-4 w-4" />
          {t("tc_copy_link")}
        </button>
        <div className="my-1 h-px bg-border" />
        {links.map((l) => (
          <a
            key={l.label}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent"
          >
            <span className="flex h-4 w-4 items-center justify-center">{l.icon}</span>
            {l.label}
          </a>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/* ---------- inline brand glyphs (currentColor) ---------- */

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
      <path d="M18.244 2H21.5l-7.5 8.57L22.5 22h-6.84l-5.36-6.99L4.1 22H.84l8.03-9.18L1.5 2h6.99l4.85 6.41L18.244 2Zm-2.4 18h1.9L7.26 4H5.27l10.575 16Z" />
    </svg>
  );
}
function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.23.2 2.23.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.77l-.44 2.89h-2.33v6.99A10 10 0 0 0 22 12Z" />
    </svg>
  );
}
function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5.001 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm7 0h3.8v1.7h.05c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.4c0-1.29-.02-2.95-1.8-2.95-1.8 0-2.08 1.4-2.08 2.86V21h-4V9Z" />
    </svg>
  );
}
function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M20.52 3.48A11.94 11.94 0 0 0 12.01 0C5.4 0 .05 5.35.05 11.96c0 2.11.55 4.17 1.6 5.98L0 24l6.22-1.63a11.93 11.93 0 0 0 5.78 1.47h.01c6.6 0 11.96-5.35 11.96-11.96 0-3.2-1.25-6.2-3.45-8.4ZM12 21.8c-1.78 0-3.52-.48-5.05-1.39l-.36-.21-3.69.97.99-3.6-.24-.37A9.78 9.78 0 0 1 2.2 11.96C2.2 6.55 6.6 2.16 12.01 2.16c2.62 0 5.08 1.02 6.93 2.87a9.76 9.76 0 0 1 2.86 6.93c0 5.41-4.4 9.84-9.8 9.84Zm5.4-7.36c-.3-.15-1.76-.87-2.04-.97-.27-.1-.47-.15-.67.15s-.77.97-.94 1.16c-.17.2-.34.22-.64.07s-1.25-.46-2.38-1.47c-.88-.78-1.47-1.74-1.64-2.04-.17-.3-.02-.46.13-.6.13-.13.3-.34.45-.5.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.5l-.57-.01c-.2 0-.52.07-.79.37s-1.04 1.01-1.04 2.47 1.07 2.86 1.22 3.06c.15.2 2.1 3.21 5.1 4.5.71.3 1.27.48 1.7.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
    </svg>
  );
}
function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M9.04 15.47 8.7 20a1 1 0 0 0 1.6.45l2.6-2.5 5.4 3.95c.99.55 1.7.26 1.94-.92l3.52-16.5c.3-1.45-.53-2.02-1.5-1.66L1.95 9.95c-1.42.55-1.4 1.34-.25 1.7l5.43 1.7L19.55 5.7c.6-.4 1.14-.18.7.22Z" />
    </svg>
  );
}
