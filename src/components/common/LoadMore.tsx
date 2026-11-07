import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt, useI18n } from "@/lib/i18n";

/** Number of rows per page of the paginated lists (P5 / A3). */
export const PAGE_SIZE = 60;

/** Rows from…to of a page, for supabase .range(). */
export const pageRange = (page: number): [number, number] => [
  page * PAGE_SIZE,
  page * PAGE_SIZE + PAGE_SIZE - 1,
];

/**
 * "12 of 340 — Show more" under a paginated list: the API returns at most
 * 1,000 rows, so a list read in one request would stop there without a word.
 */
export function LoadMore({
  shown,
  total,
  hasMore,
  loading,
  onMore,
}: {
  shown: number;
  total: number | null | undefined;
  hasMore: boolean;
  loading: boolean;
  onMore: () => void;
}) {
  const { t } = useI18n();
  if (!shown) return null;
  return (
    <div className="flex flex-col items-center gap-2 py-2 text-sm text-muted-foreground">
      {total != null && <span>{fmt(t("pg_shown"), { shown, total })}</span>}
      {hasMore && (
        <Button variant="outline" size="sm" onClick={onMore} disabled={loading}>
          {loading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
          {t("pg_load_more")}
        </Button>
      )}
    </div>
  );
}
