import { Landmark, LockKeyhole, Mail, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { SignInFrame } from "@/components/SignInFrame";
import { Field, PasswordField, SelectField } from "@/components/ui/Field";
import { BANKS } from "@/lib/labels";

export const metadata: Metadata = { title: "Request access · Golden Hour" };

export default function SignupPage() {
  return (
    <SignInFrame title="Request access" text="An admin checks each request">
      <AuthForm path="/auth/signup" action="Request access">
        <Field label="Name" icon={<UserRound size={20} />} name="name" autoComplete="name" placeholder="Your full name" required />
        <Field label="Email" icon={<Mail size={20} />} name="email" type="email" placeholder="you@bank.com" autoComplete="username" required />
        <PasswordField label="Password" icon={<LockKeyhole size={20} />} name="password" autoComplete="new-password" placeholder="Choose a password" required />
        <SelectField label="Bank" icon={<Landmark size={20} />} name="bank" defaultValue="" required>
          <option value="" disabled>Choose your bank</option>
          {BANKS.map((bank) => <option key={bank}>{bank}</option>)}
        </SelectField>
      </AuthForm>
      <p className="text-center">Already have access? <Link href="/login" className="font-medium text-primary underline">Sign in</Link></p>
    </SignInFrame>
  );
}
