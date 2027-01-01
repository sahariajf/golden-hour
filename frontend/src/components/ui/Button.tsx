import { Check } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";

const styles = {
  primary: "bg-primary text-white hover:bg-primary-dark",
  dark: "bg-dusk text-white hover:bg-dusk-raised",
  secondary: "border border-field bg-surface text-ink hover:bg-page",
  danger: "bg-lost text-white hover:opacity-90",
  /** Only on dark blue. */
  gold: "bg-gold text-dusk hover:opacity-90 focus-visible:outline-white",
  onDark: "text-white hover:bg-dusk-raised focus-visible:outline-gold",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof styles;
  /** Shows that the click is being handled. The button can't be used meanwhile. */
  progress?: "busy" | "done" | null;
};

export function Button({ variant = "primary", className = "", type = "button", progress, disabled, children, ...props }: Props) {
  return (
    <button
      type={type}
      disabled={disabled || Boolean(progress)}
      className={`relative inline-flex h-12 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-control px-4 font-medium transition duration-[120ms] active:scale-[0.98] disabled:cursor-not-allowed ${progress ? "" : "disabled:opacity-60"} ${styles[variant]} ${className}`}
      {...props}
    >
      {progress && <span aria-hidden className={`absolute inset-0 bg-current opacity-25 ${progress === "busy" ? "progress-busy" : ""}`} />}
      {progress === "done" && <Check size={20} aria-hidden />}
      {children}
    </button>
  );
}
