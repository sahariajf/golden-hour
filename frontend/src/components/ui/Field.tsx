"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const control = "w-full rounded-control border border-field bg-surface px-3";

type Labelled = { label: string };

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & Labelled) {
  const id = useId();
  return (
    <Row id={id} label={label}>
      <input id={id} className={`h-12 ${control}`} {...props} />
    </Row>
  );
}

export function PasswordField({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & Labelled) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Row id={id} label={label}>
      <div className="relative">
        <input id={id} className={`h-12 pr-12 ${control}`} {...props} type={visible ? "text" : "password"} />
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

export function SelectField({ label, ...props }: SelectHTMLAttributes<HTMLSelectElement> & Labelled) {
  const id = useId();
  return (
    <Row id={id} label={label}>
      <select id={id} className={`h-12 ${control}`} {...props} />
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

function Row({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">{label}</label>
      {children}
    </div>
  );
}
