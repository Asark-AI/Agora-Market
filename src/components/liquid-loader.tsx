'use client';

import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";
import { LoadingSpinner } from '@/components/agora-loading';

export function LiquidLoader(props: HTMLAttributes<HTMLSpanElement>) {
  const { className, ...restProps } = props;
  return (
    <span
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={cn('inline-flex size-5 items-center justify-center', className)}
      {...restProps}
    >
      <LoadingSpinner size="sm" />
    </span>
  );
}
