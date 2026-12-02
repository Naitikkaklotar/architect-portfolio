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
    const query = window.matchMedia("(max-width: 767px)");
    let alive = true;

    function start() {
      if (!alive) return;
      video.muted = true;
      const pending = video.play();
      if (pending) pending.catch(() => {});
    }

    function pick() {
      const next = query.matches && mobileSrc ? mobileSrc : src;
      if (video.getAttribute("src") !== next) {
        video.src = next;
        video.load();
      }
      if (video.readyState >= 2) start();
      else video.addEventListener("canplay", start, { once: true });
    }

    pick();
    query.addEventListener("change", pick);
    return () => {
      alive = false;
      query.removeEventListener("change", pick);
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
      preload="auto"
      poster={poster}
      aria-label={alt}
    />
  );
}
