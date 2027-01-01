import { Suspense } from "react";
import { DocumentList } from "@/components/DocumentList";
import { Skeleton } from "@/components/ui/Skeleton";

export default function DocumentsPage() {
  return <Suspense fallback={<Skeleton />}><DocumentList /></Suspense>;
}
