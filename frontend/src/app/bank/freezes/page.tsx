import { Suspense } from "react";
import { FreezeList } from "@/components/FreezeList";
import { Skeleton } from "@/components/ui/Skeleton";

export default function FreezesPage() {
  return <Suspense fallback={<Skeleton />}><FreezeList /></Suspense>;
}
