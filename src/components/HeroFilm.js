"use client";

import { useReducedMotion } from "framer-motion";
import RevealImage from "./RevealImage";

export default function HeroFilm({ src, poster, alt }) {
  const reduce = useReducedMotion();

  if (reduce || !src) {
    return <RevealImage src={poster} alt={alt} aspect="auto" priority sizes="100vw" />;
  }

  return (
    <video
      className="absolute inset-0 h-full w-full object-cover"
      autoPlay
      muted
      loop
      playsInline
      poster={poster}
      src={src}
      aria-label={alt}
    />
  );
}
