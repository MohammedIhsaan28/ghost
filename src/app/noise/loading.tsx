import { Skeleton } from "@/components/ui/skeleton";

export default function NoiseLoading() {
  return (
    <div className="mx-auto grid w-[min(1180px,94vw)] gap-5 py-6">
      <Skeleton className="h-44 rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
      <Skeleton className="h-44 rounded-2xl" />
    </div>
  );
}
