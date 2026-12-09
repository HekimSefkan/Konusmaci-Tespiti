import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/80 text-[var(--studio-fg-muted)]",
        accent:
          "border-[var(--studio-accent)]/35 bg-[var(--studio-accent)]/12 text-[var(--studio-accent)]",
        success:
          "border-[var(--studio-success)]/35 bg-[var(--studio-success)]/12 text-[var(--studio-success)]",
        warn:
          "border-[var(--studio-warn)]/35 bg-[var(--studio-warn)]/12 text-[var(--studio-warn)]",
        danger:
          "border-[var(--studio-danger)]/35 bg-[var(--studio-danger)]/12 text-[var(--studio-danger)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge };
