import Image from "next/image";

import { cn } from "@/lib/utils";

const LOGO_SRC = "/chatsql-logo.png";

type Variant = "sidebar" | "header" | "login" | "hero";

const variantClass: Record<Variant, string> = {
  sidebar: "h-8 w-8 shrink-0 rounded-lg object-contain",
  header: "h-7 w-7 shrink-0 object-contain",
  login: "h-12 w-auto max-w-[min(100%,220px)] object-contain object-left",
  hero: "h-14 w-14 object-contain p-0.5",
};

const variantDims: Record<Variant, { width: number; height: number }> = {
  sidebar: { width: 64, height: 64 },
  header: { width: 56, height: 56 },
  login: { width: 220, height: 56 },
  hero: { width: 112, height: 112 },
};

export function AppLogo({
  variant = "sidebar",
  className,
  priority,
}: {
  variant?: Variant;
  className?: string;
  /** Set on LCP / above-the-fold instances. */
  priority?: boolean;
}) {
  const d = variantDims[variant];
  const isDecorative = variant === "sidebar" || variant === "header" || variant === "hero";

  return (
    <Image
      src={LOGO_SRC}
      alt={isDecorative ? "" : "ChatSQL"}
      width={d.width}
      height={d.height}
      className={cn(variantClass[variant], className)}
      priority={priority ?? variant === "login"}
      sizes={variant === "login" ? "(max-width: 448px) 100vw, 220px" : undefined}
    />
  );
}
