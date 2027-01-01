import { Suspense } from "react";
import { Overview } from "@/components/Overview";
import { Skeleton } from "@/components/ui/Skeleton";

export default function AdminPage() {
  return <Suspense fallback={<Skeleton shape="overview" />}><Overview /></Suspense>;
}
