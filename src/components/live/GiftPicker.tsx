import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { listGiftCatalog, sendLiveGift } from "@/lib/live.functions";
import { Button } from "@/components/ui/button";
import { useI18n, errorText } from "@/lib/i18n";

export function GiftPicker({ streamId }: { streamId: string }) {
  const { t } = useI18n();
  const fetchGifts = useServerFn(listGiftCatalog);
  const send = useMutation({ mutationFn: useServerFn(sendLiveGift) });
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["gift-catalog"], queryFn: () => fetchGifts() });

  const onSend = async (code: string) => {
    try {
      await send.mutateAsync({ data: { stream_id: streamId, gift_code: code, qty: 1 } });
      qc.invalidateQueries({ queryKey: ["my-coins"] });
    } catch (e) {
      toast.error(errorText(e, t, "gift_low_balance"));
    }
  };

  return (
    <div className="grid grid-cols-4 gap-2 p-2">
      {(q.data ?? []).map((g) => (
        <Button
          key={g.id}
          variant="outline"
          className="flex h-auto flex-col gap-1 py-2"
          onClick={() => onSend(g.code)}
          disabled={send.isPending}
        >
          <span className="text-2xl">{g.icon}</span>
          <span className="text-xs">{g.label_fr}</span>
          <span className="text-[10px] text-yellow-600">🪙 {g.coin_cost}</span>
        </Button>
      ))}
    </div>
  );
}
