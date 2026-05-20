import { Link } from "@tanstack/react-router";
import { useCompare } from "@/hooks/use-compare";
import { Button } from "@/components/ui/button";
import { GitCompare, X } from "lucide-react";

export function CompareBar() {
  const { ids, clear } = useCompare();
  if (ids.length === 0) return null;
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-background border rounded-full shadow-lg px-3 py-2 flex items-center gap-2">
      <GitCompare className="h-4 w-4 text-primary" />
      <span className="text-sm font-medium">{ids.length} produit{ids.length > 1 ? "s" : ""}</span>
      <Button asChild size="sm">
        <Link to="/compare">Comparer</Link>
      </Button>
      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={clear}>
        <X className="h-3 w-3" />
      </Button>
    </div>
  );
}
