"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface RecipePhotoProps {
  src: string | null;
  alt: string;
  // Lazy on cards, eager for the main image on the detail page.
  loading: "lazy" | "eager";
  className?: string;
  // Shown without an image, and if the image fails to load, for example a link that has expired.
  fallback: ReactNode;
}

export const RecipePhoto = ({ src, alt, loading, className, fallback }: RecipePhotoProps) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  if (src === null || failedSrc === src) {
    return fallback;
  }

  return (
    // A signed storage URL that changes every hour, which next/image cannot cache or optimise.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={loading === "eager" ? "high" : undefined}
      // A cached image can finish before onLoad is attached, so check once on mount too.
      ref={(image) => {
        if (image?.complete && image.naturalWidth > 0) {
          setLoadedSrc(src);
        }
      }}
      onLoad={() => setLoadedSrc(src)}
      onError={() => setFailedSrc(src)}
      // Fades in over the placeholder tint instead of popping in line by line.
      className={cn(
        "size-full object-cover transition-opacity duration-300 ease-out",
        loadedSrc === src ? "opacity-100" : "opacity-0",
        className,
      )}
    />
  );
};
