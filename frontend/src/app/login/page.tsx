import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { SignInFrame } from "@/components/SignInFrame";
import { Field, PasswordField } from "@/components/ui/Field";

export const metadata: Metadata = { title: "Sign in · Golden Hour" };

export default function LoginPage() {
  return (
    <SignInFrame title="Sign in">
      <AuthForm path="/auth/login" action="Sign in">
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <PasswordField label="Password" name="password" autoComplete="current-password" required />
      </AuthForm>
      <p>New here? <Link href="/signup" className="font-medium text-primary underline">Request access</Link></p>
    </SignInFrame>
  );
}
