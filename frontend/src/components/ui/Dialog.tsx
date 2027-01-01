"use client";

import { useId, useLayoutEffect, useRef } from "react";

type Props = { title: string; onClose: () => void; children: React.ReactNode };

/** Open while it is on the page. Escape closes it, and the browser keeps the focus inside. */
export function Dialog({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // A layout effect closes it while it is still on the page, so the browser gives the focus back.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(560px,calc(100vw-32px))] rounded-panel bg-surface p-4 text-ink shadow-xl sm:p-6"
    >
      <h2 id={titleId} className="mb-4 text-xl font-semibold">{title}</h2>
      {children}
    </dialog>
  );
}
