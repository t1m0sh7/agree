import { Skeleton } from "@/components/ui/Skeleton";

export function LoadingPanel() {
  return (
    <div className="panel glass" role="status" aria-label="Загружаем">
      <Skeleton width="45%" />
    </div>
  );
}
