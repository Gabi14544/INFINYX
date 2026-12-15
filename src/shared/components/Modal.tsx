import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Props = { dismissBackdrop?: boolean; title: string; className?: string; busy?: boolean; close: () => void; children: ReactNode };
export default function Modal({ dismissBackdrop, title, className = "panel", close, busy, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-label={title}
      className={className}
      onClick={(event) => {
        if (!busy && event.target === ref.current && dismissBackdrop) close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!busy) close();
      }}
    >
      {children}
    </dialog>,
    document.body,
  );
}
