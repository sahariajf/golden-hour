import type { Metadata } from "next";
import { Anek_Bangla } from "next/font/google";
import "./globals.css";

const anek = Anek_Bangla({ subsets: ["bengali", "latin"], variable: "--font-anek" });

export const metadata: Metadata = {
  title: "Golden Hour",
  description: "Stolen money, stopped before it becomes cash.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={anek.variable}>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
