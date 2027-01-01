import { Suspense } from "react";
import { AnswerList } from "@/components/AnswerList";
import { Skeleton } from "@/components/ui/Skeleton";

export default function AdminAnswersPage() {
  return <Suspense fallback={<Skeleton shape="cards" />}><AnswerList /></Suspense>;
}
