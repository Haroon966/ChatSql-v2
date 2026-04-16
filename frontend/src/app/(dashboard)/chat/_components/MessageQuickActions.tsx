"use client";

import type { ReactNode } from "react";
import { Copy, PencilLine, RefreshCw } from "lucide-react";

import { cn } from "@/lib/utils";

function ActionBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-md text-text-secondary outline-none",
        "transition-[color,transform,background-color] duration-150 ease-out",
        "hover:bg-surface-2 hover:text-text-primary active:scale-95",
        "focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1",
        "disabled:pointer-events-none disabled:opacity-40",
      )}
    >
      {children}
    </button>
  );
}

interface Props {
  onCopy: () => void;
  onRegenerate?: () => void;
  onEdit?: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Hover-revealed (lg+) pill toolbar. Below `lg`, stays visible for touch / small screens.
 */
export function MessageQuickActions({ onCopy, onRegenerate, onEdit, disabled, className }: Props) {
  return (
    <div
      role="toolbar"
      aria-label="Message quick actions"
      className={cn(
        "pointer-events-auto z-20 flex items-center gap-0.5 rounded-[10px] border border-border/90 bg-surface-1/95 p-0.5 shadow-[0_4px_24px_rgba(0,0,0,0.12)] backdrop-blur-md",
        "opacity-100 translate-y-0 scale-100",
        "lg:pointer-events-none lg:opacity-0 lg:translate-y-1 lg:scale-[0.96]",
        "lg:group-hover/message:pointer-events-auto lg:group-hover/message:opacity-100 lg:group-hover/message:translate-y-0 lg:group-hover/message:scale-100",
        "lg:group-focus-within/message:pointer-events-auto lg:group-focus-within/message:opacity-100 lg:group-focus-within/message:translate-y-0 lg:group-focus-within/message:scale-100",
        "motion-safe:transition-[opacity,transform,box-shadow] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.34,1.25,0.64,1)]",
        "motion-reduce:transition-none motion-reduce:lg:opacity-100 motion-reduce:lg:scale-100 motion-reduce:lg:translate-y-0 motion-reduce:lg:pointer-events-auto",
        className,
      )}
    >
      <ActionBtn label="Copy" onClick={onCopy} disabled={disabled}>
        <Copy className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
      </ActionBtn>
      {onRegenerate ? (
        <ActionBtn label="Regenerate" onClick={onRegenerate} disabled={disabled}>
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
        </ActionBtn>
      ) : null}
      {onEdit ? (
        <ActionBtn label="Edit in composer" onClick={onEdit} disabled={disabled}>
          <PencilLine className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
        </ActionBtn>
      ) : null}
    </div>
  );
}
