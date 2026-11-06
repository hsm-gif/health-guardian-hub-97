import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Coins } from "lucide-react";
import { toast } from "sonner";
import { claimDailyCoins, getMyCoins } from "@/lib/live.functions";
import { Button } from "@/components/ui/button";
import { useI18n, errorText } from "@/lib/i18n";

export function CoinBalance() {
  const { t } = useI18n();
  const fetchCoins = useServerFn(getMyCoins);
  const claim = useMutation({ mutationFn: useServerFn(claimDailyCoins) });
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["my-coins"], queryFn: () => fetchCoins() });
  const today = new Date().toISOString().slice(0, 10);
  const canClaim = q.data && q.data.daily_last_reset !== today;

  const onClaim = async () => {
    try {
      const res = await claim.mutateAsync({});
      if (res.claimed) toast.success(`+${res.bonus} coins !`);
      else toast.info(t("coins_claimed"));
      qc.invalidateQueries({ queryKey: ["my-coins"] });
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  return (
    <div className="flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-sm">
      <Coins className="h-4 w-4 text-yellow-500" />
      <span className="font-semibold">{q.data?.balance ?? 0}</span>
      {canClaim && (
        <Button size="sm" variant="ghost" className="h-6 px-2" onClick={onClaim}>
          +100
        </Button>
      )}
    </div>
  );
}
