import { useState } from "react";
import { toast } from "sonner";
import {
  Share2,
  Copy,
  Facebook,
  Linkedin,
  Mail,
  MessageCircle,
  Send,
  Twitter,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/lib/i18n";

type Props = {
  url: string;
  title: string;
  description?: string;
  label?: string;
  size?: "default" | "sm" | "lg" | "icon";
  variant?: "default" | "outline" | "ghost" | "secondary";
  className?: string;
};

export function ShareProfileButton({
  url,
  title,
  description,
  label: labelProp,
  size = "sm",
  variant = "outline",
  className,
}: Props) {
  const { t } = useI18n();
  const label = labelProp ?? t("share_label");
  const [open, setOpen] = useState(false);
  const text = description || title;

  const encUrl = encodeURIComponent(url);
  const encText = encodeURIComponent(text);
  const encTitle = encodeURIComponent(title);

  const networks = [
    {
      key: "whatsapp",
      label: "WhatsApp",
      Icon: MessageCircle,
      href: `https://wa.me/?text=${encText}%20${encUrl}`,
    },
    {
      key: "facebook",
      label: "Facebook",
      Icon: Facebook,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`,
    },
    {
      key: "twitter",
      label: "X / Twitter",
      Icon: Twitter,
      href: `https://twitter.com/intent/tweet?url=${encUrl}&text=${encText}`,
    },
    {
      key: "linkedin",
      label: "LinkedIn",
      Icon: Linkedin,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`,
    },
    {
      key: "telegram",
      label: "Telegram",
      Icon: Send,
      href: `https://t.me/share/url?url=${encUrl}&text=${encText}`,
    },
    {
      key: "email",
      label: t("common_email"),
      Icon: Mail,
      href: `mailto:?subject=${encTitle}&body=${encText}%0A%0A${encUrl}`,
    },
  ];

  const nativeShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text: description, url });
        return true;
      } catch {
        return false;
      }
    }
    return false;
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("link_copied"));
    } catch {
      toast.error(t("share_copy_error"));
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          size={size}
          variant={variant}
          className={className}
          onClick={async (e) => {
            // On mobile, try native share first
            if (await nativeShare()) {
              e.preventDefault();
              setOpen(false);
            }
          }}
        >
          <Share2 className="h-4 w-4" />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>{t("share_via")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {networks.map((n) => (
          <DropdownMenuItem key={n.key} asChild>
            <a href={n.href} target="_blank" rel="noopener noreferrer">
              <n.Icon className="h-4 w-4" />
              {n.label}
            </a>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={copy}>
          <Copy className="h-4 w-4" />
          {t("tc_copy_link")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
