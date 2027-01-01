"use client";

import { Suspense } from "react";
import { AnswerList } from "@/components/AnswerList";
import { Skeleton } from "@/components/ui/Skeleton";

export default function BankAnswersPage() {
  return <Suspense fallback={<Skeleton shape="cards" />}><AnswerList documentHref={(id) => `/bank/documents?open=${encodeURIComponent(id)}`} /></Suspense>;
}
