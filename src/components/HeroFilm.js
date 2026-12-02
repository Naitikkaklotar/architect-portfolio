"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import RevealImage from "./RevealImage";

export default function HeroFilm({ src, mobileSrc, poster, alt }) {
  const reduce = useReducedMotion();
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return undefined;
    let alive = true;

    function start() {
      if (!alive) return;
      video.muted = true;
      const pending = video.play();
      if (pending) pending.catch(() => {});
    }

    if (video.readyState >= 2) start();
    else video.addEventListener("canplay", start, { once: true });
    return () => {
      alive = false;
    };
  }, [src, mobileSrc]);

  if (reduce || !src) {
    return <RevealImage src={poster} alt={alt} aspect="auto" priority sizes="100vw" />;
  }

  return (
    <video
      ref={videoRef}
      className="absolute inset-0 h-full w-full object-cover"
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      poster={poster}
      aria-label={alt}
    >
      {mobileSrc ? <source src={mobileSrc} media="(max-width: 767px)" type="video/mp4" /> : null}
      <source src={src} type="video/mp4" />
    </video>
  );
}
