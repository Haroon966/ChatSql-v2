import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface Props {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className }: Props) {
  return (
    <div className={cn("rounded-xl border border-border bg-surface-1 p-8 text-center", className)}>
      <h2 className="text-title text-text-primary">{title}</h2>
      {description ? <p className="text-body text-text-secondary mt-2">{description}</p> : null}
      {action ? <div className="mt-6 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-center">{action}</div> : null}
    </div>
  );
}
