"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const control = "w-full rounded-control border border-field bg-surface px-3 placeholder:text-muted";

type Labelled = { label: string };
/** An icon says nothing new, so it is only for the eye. */
type WithIcon = Labelled & { icon?: React.ReactNode };

export function Field({ label, icon, ...props }: InputHTMLAttributes<HTMLInputElement> & WithIcon) {
  const id = useId();
  return (
    <Row id={id} label={label}>
      <div className="relative">
        <FieldIcon icon={icon} />
        <input id={id} className={`h-12 ${control} ${icon ? "pl-11" : ""}`} {...props} />
      </div>
    </Row>
  );
}

export function PasswordField({ label, icon, ...props }: InputHTMLAttributes<HTMLInputElement> & WithIcon) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Row id={id} label={label}>
      <div className="relative">
        <FieldIcon icon={icon} />
        <input id={id} className={`h-12 pr-12 ${control} ${icon ? "pl-11" : ""}`} {...props} type={visible ? "text" : "password"} />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible(!visible)}
          className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-control text-muted"
        >
          <Icon size={20} aria-hidden />
        </button>
      </div>
    </Row>
  );
}

export function SelectField({ label, icon, ...props }: SelectHTMLAttributes<HTMLSelectElement> & WithIcon) {
  const id = useId();
  return (
    <Row id={id} label={label}>
      <div className="relative">
        <FieldIcon icon={icon} />
        <select id={id} className={`h-12 ${control} ${icon ? "pl-11" : ""}`} {...props} />
      </div>
    </Row>
  );
}

export function TextAreaField({ label, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Labelled) {
  const id = useId();
  return (
    <Row id={id} label={label}>
      <textarea id={id} rows={6} className={`py-3 ${control}`} {...props} />
    </Row>
  );
}

function FieldIcon({ icon }: { icon: React.ReactNode }) {
  if (!icon) return null;
  return <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">{icon}</span>;
}

function Row({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">{label}</label>
      {children}
    </div>
  );
}
