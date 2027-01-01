import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { SignInFrame } from "@/components/SignInFrame";
import { Field, PasswordField, SelectField } from "@/components/ui/Field";
import { BANKS } from "@/lib/labels";

export const metadata: Metadata = { title: "Request access · Golden Hour" };

export default function SignupPage() {
  return (
    <SignInFrame title="Request access">
      <AuthForm path="/auth/signup" action="Request access">
        <Field label="Name" name="name" autoComplete="name" required />
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <PasswordField label="Password" name="password" autoComplete="new-password" required />
        <SelectField label="Bank" name="bank" defaultValue="" required>
          <option value="" disabled>Choose your bank</option>
          {BANKS.map((bank) => <option key={bank}>{bank}</option>)}
        </SelectField>
      </AuthForm>
      <p>Already have access? <Link href="/login" className="font-medium text-primary underline">Sign in</Link></p>
    </SignInFrame>
  );
}
