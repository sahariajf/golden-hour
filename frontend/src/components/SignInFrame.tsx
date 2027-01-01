import { Check } from "lucide-react";
import { ChasePicture } from "./ChasePicture";
import { Logo } from "./Logo";

const after = (order: number) => ({ animationDelay: `${order * 80}ms` });

const points = ["Follow money across five banks", "See the reason for each freeze", "Know what the AI is unsure about"];

type Props = { title: string; text: string; children: React.ReactNode };

/** One white card: the picture with the idea on the left, and the form on the right. */
export function SignInFrame({ title, text, children }: Props) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-linear-150 from-dusk via-primary to-dusk p-4 sm:p-8">
      <div className="grid w-full max-w-md gap-2 rounded-hero bg-surface p-3 lg:max-w-5xl lg:grid-cols-2">
        <section className="relative flex flex-col justify-between gap-4 overflow-hidden rounded-panel bg-dusk p-4 text-white sm:p-6 lg:gap-6 lg:p-8">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
            <path d="M0 0H62L0 52Z" fill="var(--color-primary)" />
            <path d="M72 0H82L0 69V60Z" fill="var(--color-dusk-raised)" />
          </svg>
          <div className="rise relative"><Logo /></div>
          <div className="relative"><ChasePicture /></div>
          <div className="relative flex flex-col gap-3">
            <p className="rise text-2xl leading-tight font-bold text-balance lg:text-[30px]" style={after(1)}>
              Stop stolen money before it becomes cash
            </p>
            <p className="rise text-gold lg:text-lg" lang="bn" style={after(2)}>চুরি হওয়া টাকা নগদ হওয়ার আগেই থামান</p>
            <ul className="rise hidden flex-col gap-3 pt-2 lg:flex" style={after(3)}>
              {points.map((point) => (
                <li key={point} className="flex items-center gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-dusk-raised text-gold">
                    <Check size={16} aria-hidden />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>
        </section>
        <main className="flex flex-col justify-center gap-6 p-4 sm:p-6 lg:p-12">
          <div className="flex flex-col gap-2 text-center">
            <h1 className="text-[28px] font-bold">{title}</h1>
            <p className="text-muted">{text}</p>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
