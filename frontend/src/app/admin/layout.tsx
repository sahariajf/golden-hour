import { Area } from "@/components/Area";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <Area role="ADMIN">{children}</Area>;
}
