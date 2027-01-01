import { Suspense } from "react";
import { CaseList } from "@/components/CaseList";
import { Skeleton } from "@/components/ui/Skeleton";

export default function CasesPage() {
  return <Suspense fallback={<Skeleton />}><CaseList base="/admin/cases" /></Suspense>;
}
