'use client';

import Image, { type ImageProps } from 'next/image';
import { ImageOff } from 'lucide-react';
import { useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export function AgoraImage({
  alt,
  className,
  onLoad,
  onError,
  src,
  ...props
}: ImageProps) {
  const sourceKey = typeof src === 'string' ? src : 'src' in src ? src.src : src.default.src;
  const [loadedSource, setLoadedSource] = useState<string | null>(null);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const isLoaded = loadedSource === sourceKey;
  const hasFailed = failedSource === sourceKey;

  return (
    <>
      {!isLoaded && !hasFailed && (
        <Skeleton className="absolute inset-0 z-[1] rounded-none border-0 bg-[#171B1F]" />
      )}
      {hasFailed ? (
        <span
          role="img"
          aria-label={alt ? `${alt} image unavailable` : 'Image unavailable'}
          className="absolute inset-0 flex items-center justify-center bg-[#171B1F] text-[#858B94]"
        >
          <ImageOff aria-hidden="true" className="size-6" />
        </span>
      ) : (
        <Image
          {...props}
          src={src}
          alt={alt}
          onLoad={(event) => {
            setLoadedSource(sourceKey);
            onLoad?.(event);
          }}
          onError={(event) => {
            setFailedSource(sourceKey);
            onError?.(event);
          }}
          className={cn(
            'motion-safe:transition-opacity motion-safe:duration-200',
            isLoaded ? 'opacity-100' : 'opacity-0',
            className,
          )}
        />
      )}
    </>
  );
}
