import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-[28px] font-bold">This page doesn&apos;t exist, or you can&apos;t see it.</h1>
      <Link href="/" className="font-medium text-primary underline">Go to the first page</Link>
    </main>
  );
}
