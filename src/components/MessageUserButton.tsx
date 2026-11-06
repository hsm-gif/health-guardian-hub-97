import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { MessageSquare, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { openOrCreateDirectConversation, openOrCreateClinicConversation } from "@/lib/messaging";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

type Props =
  | {
      target: "user";
      userId: string;
      label?: string;
      variant?: "default" | "outline" | "secondary";
      size?: "default" | "sm";
    }
  | {
      target: "clinic";
      clinicId: string;
      label?: string;
      variant?: "default" | "outline" | "secondary";
      size?: "default" | "sm";
    };

export function MessageUserButton(props: Props) {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const label = props.label || t("pub_message");

  const handle = async () => {
    if (!user) {
      navigate({ to: "/login" });
      return;
    }
    setLoading(true);
    try {
      const convId =
        props.target === "user"
          ? await openOrCreateDirectConversation(props.userId)
          : await openOrCreateClinicConversation(props.clinicId);
      navigate({ to: "/messages", search: { c: convId } });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t("error");
      if (msg === "recipient_blocks_messages") {
        toast.error(t("msg_refuses"));
      } else if (msg === "cannot_message_self") {
        toast.error(t("msg_self"));
      } else {
        toast.error(t("msg_open_failed"));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      onClick={handle}
      disabled={loading}
      variant={props.variant ?? "default"}
      size={props.size ?? "sm"}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <MessageSquare className="h-4 w-4" />
      )}
      {label}
    </Button>
  );
}
