import type { ButtonHTMLAttributes } from "react";

const styles = {
  primary: "bg-primary text-white hover:bg-primary-dark",
  secondary: "border border-field bg-surface text-ink hover:bg-page",
  danger: "bg-lost text-white hover:opacity-90",
  onDark: "text-white hover:bg-dusk-raised focus-visible:outline-gold",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof styles };

export function Button({ variant = "primary", className = "", type = "button", ...props }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-control px-4 font-medium transition duration-[120ms] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
