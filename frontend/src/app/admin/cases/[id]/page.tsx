import { CaseView } from "@/components/CaseView";

export default async function CasePage({ params }: PageProps<"/admin/cases/[id]">) {
  const { id } = await params;
  return <CaseView key={id} id={id} base="/admin/cases" />;
}
