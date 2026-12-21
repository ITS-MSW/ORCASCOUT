import { Badge } from "../ui/badge";
import { stageAppearance } from "../devl/jobs-pipeline";
import { stageName } from "../../data/jobs";

type BadgeVariant = "secondary" | "info" | "warning" | "success" | "error" | "outline";
const stageBadge: Record<string, BadgeVariant> = {
  saved: "secondary",
  applied: "info",
  interview: "warning",
  offer: "success",
  rejected: "error",
};

/** A job's board stage as a badge with its icon, the same in every details panel. */
export function StageBadge({ status, size }: { status: string; size?: "lg" }) {
  const Icon = stageAppearance(status).icon;
  return (
    <Badge variant={stageBadge[status] ?? "outline"} size={size}>
      <Icon aria-hidden />
      {stageName(status)}
    </Badge>
  );
}
