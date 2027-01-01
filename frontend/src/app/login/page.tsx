import { LockKeyhole, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { SignInFrame } from "@/components/SignInFrame";
import { Field, PasswordField } from "@/components/ui/Field";

export const metadata: Metadata = { title: "Sign in · Golden Hour" };

export default function LoginPage() {
  return (
    <SignInFrame title="Welcome back" text="Sign in to continue to Golden Hour">
      <AuthForm path="/auth/login" action="Sign in">
        <Field label="Email" icon={<Mail size={20} />} name="email" type="email" placeholder="you@bank.com" autoComplete="username" required />
        <PasswordField label="Password" icon={<LockKeyhole size={20} />} name="password" autoComplete="current-password" placeholder="Your password" required />
      </AuthForm>
      <p className="text-center">New here? <Link href="/signup" className="font-medium text-primary underline">Request access</Link></p>
    </SignInFrame>
  );
}
