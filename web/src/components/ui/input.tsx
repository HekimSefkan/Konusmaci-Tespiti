import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/70 px-3.5 py-2 text-sm text-[var(--studio-fg)] placeholder:text-[var(--studio-fg-subtle)] transition-colors duration-150 focus:border-[var(--studio-border-strong)] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export { Input };
