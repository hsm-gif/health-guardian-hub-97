import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import type { MyLab } from "@/hooks/use-my-labs";

/** Lab chooser, shown only to users working in several labs. */
export function LabPicker({
  labs,
  current,
  onChange,
}: {
  labs: MyLab[];
  current: MyLab | null;
  onChange: (id: string) => void;
}) {
  const { t } = useI18n();
  if (labs.length < 2 || !current) return null;
  return (
    <div className="max-w-xs space-y-1">
      <Label htmlFor="lab-picker">{t("lis_lab")}</Label>
      <Select value={current.id} onValueChange={onChange}>
        <SelectTrigger id="lab-picker">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {labs.map((l) => (
            <SelectItem key={l.id} value={l.id}>
              {l.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
