'use client';

import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

interface PageLoaderProps extends HTMLAttributes<HTMLDivElement> {
  overlay?: boolean;
}

export function PageLoader({ overlay = false, className, ...props }: PageLoaderProps) {
  const animation = (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="flex flex-col items-center gap-3"
    >
      <div
        aria-hidden="true"
        className="size-9 rounded-full border-2 border-primary/25 border-t-primary motion-safe:animate-spin motion-reduce:animate-none"
      />
      <span className="text-sm text-muted-foreground">Loading…</span>
    </div>
  );

  if (overlay) {
    return (
      <div
        className={cn("fixed inset-0 z-[999] flex items-center justify-center bg-background/80 backdrop-blur-sm", className)}
        {...props}
        aria-busy="true"
      >
        {animation}
      </div>
    );
  }

  return (
    <div
      {...props}
      className={cn("flex min-h-[40vh] w-full items-center justify-center bg-background", className)}
      aria-busy="true"
    >
      {animation}
    </div>
  );
}
