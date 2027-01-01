import { ChasePicture } from "./ChasePicture";
import { Logo } from "./Logo";

const after = (order: number) => ({ animationDelay: `${order * 80}ms` });

/** Two parts: the picture with the idea, and the form. */
export function SignInFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen gap-8 p-4 lg:grid-cols-[1.1fr_1fr] lg:gap-0">
      <section className="flex flex-col justify-between gap-8 rounded-hero bg-dusk p-6 text-white lg:p-12">
        <div className="rise"><Logo /></div>
        <ChasePicture />
        <div className="flex flex-col gap-4">
          <p className="rise text-[30px] leading-tight font-bold text-balance lg:text-[40px]" style={after(1)}>
            Stop stolen money before it becomes cash
          </p>
          <p className="rise text-xl text-gold" lang="bn" style={after(2)}>চুরি হওয়া টাকা নগদ হওয়ার আগেই থামান</p>
          <p className="rise hidden max-w-lg text-white/80 lg:block" style={after(3)}>
            Five banks follow the money together. Each freeze comes with its reason, its rule and its doubts.
          </p>
        </div>
      </section>
      <main className="flex items-center justify-center lg:p-12">
        <div className="flex w-full max-w-md flex-col gap-6 pb-8 lg:pb-0">
          <h1 className="text-[28px] font-bold">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
