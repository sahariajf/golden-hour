import { Area } from "@/components/Area";

export default function BankLayout({ children }: LayoutProps<"/bank">) {
  return <Area role="OFFICER">{children}</Area>;
}
