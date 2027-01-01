import { Suspense } from "react";
import { LiveRunView } from "@/components/LiveRunView";
import { Skeleton } from "@/components/ui/Skeleton";

export default function LivePage() {
  return <Suspense fallback={<Skeleton shape="cards" />}><LiveRunView /></Suspense>;
}
