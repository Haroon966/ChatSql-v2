"use client";

import { useEffect, useRef } from "react";

interface Props {
  open: boolean;
  reportName: string;
  onDismiss: () => void;
  onConfirm: () => void;
}

export function DeleteReportConfirmDialog({ open, reportName, onDismiss, onConfirm }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open) {
      if (!d.open) d.showModal();
      queueMicrotask(() => cancelRef.current?.focus());
    } else if (d.open) {
      d.close();
    }
  }, [open]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const onClose = () => {
      onDismiss();
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, [onDismiss]);

  return (
    <dialog
      ref={dialogRef}
      className="fixed left-[50%] top-[50%] z-[100] w-[min(calc(100vw-2rem),24rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] rounded-xl border border-border bg-surface-0 p-6 shadow-xl [&::backdrop]:bg-black/40"
      onClick={(e) => {
        if (e.target === e.currentTarget) dialogRef.current?.close();
      }}
    >
      <h2 className="text-title text-text-primary">Delete report?</h2>
      <p className="text-body text-text-secondary mt-2">
        <span className="font-medium text-text-primary">{reportName}</span> will be removed permanently. This cannot be
        undone.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
        <button
          ref={cancelRef}
          type="button"
          className="min-h-[44px] rounded-lg border border-border bg-surface-0 px-4 py-2.5 text-small font-medium text-text-secondary hover:bg-surface-1 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
          onClick={() => dialogRef.current?.close()}
        >
          Cancel
        </button>
        <button
          type="button"
          className="min-h-[44px] rounded-lg bg-error px-4 py-2.5 text-small font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
          onClick={() => {
            onConfirm();
          }}
        >
          Delete report
        </button>
      </div>
    </dialog>
  );
}
