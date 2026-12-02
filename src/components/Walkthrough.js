"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { responsiveSrc, responsiveSrcSet } from "@/lib/responsiveImage";

/**
 * Fullscreen photographs. Phones snap one photo at a time. Wider screens
 * crossfade on scroll, without moving or zooming the picture.
 */
export default function Walkthrough({
  images = [],
  title = "Project",
  backHref = "/projects",
}) {
  const rootRef = useRef(null);
  const progressRef = useRef(null);
  const key = images.map((image) => image.src).join("|");

  useEffect(() => {
    const root = rootRef.current;
    const progress = progressRef.current;
    if (!root || images.length < 2) return undefined;

    const html = document.documentElement;
    html.classList.add("walk-film");
    let alive = true;
    let cleanup = () => {};

    const panels = [...root.querySelectorAll("[data-panel]")];
    const count = progress?.querySelector("[data-count]");
    const pips = progress ? [...progress.querySelectorAll("[data-pip]")] : [];

    function showIndex(index) {
      if (count) count.textContent = pad(index + 1);
      pips.forEach((pip, i) => pip.classList.toggle("is-on", i === index));
    }

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const phone = window.matchMedia("(max-width: 767px)").matches;
    if (reduce || phone) {
      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
          if (!visible) return;
          const index = panels.indexOf(visible.target);
          if (index >= 0) showIndex(index);
        },
        { threshold: 0.6 },
      );
      panels.forEach((panel) => observer.observe(panel));
      return () => {
        alive = false;
        observer.disconnect();
        html.classList.remove("walk-film", "walk-motion", "walk-ready");
      };
    }

    html.classList.add("walk-motion");
    root.style.height = `${(images.length + 1) * 100}svh`;

    (async () => {
      const gsap = (await import("gsap")).default;
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (!alive) return;

      gsap.registerPlugin(ScrollTrigger);

      const ctx = gsap.context(() => {
        const slides = gsap.utils.toArray("[data-panel]", root);
        const n = slides.length;

        gsap.set(slides, { autoAlpha: 0 });
        gsap.set(slides[0], { autoAlpha: 1 });
        html.classList.add("walk-ready");

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.25,
            invalidateOnRefresh: true,
            onUpdate(self) {
              showIndex(Math.min(n - 1, Math.round(self.progress * (n - 1))));
            },
          },
        });

        slides.forEach((_, i) => {
          if (i === n - 1) return;
          const at = i + 0.55;
          tl.to(slides[i], { autoAlpha: 0, ease: "none", duration: 0.35 }, at);
          tl.fromTo(slides[i + 1], { autoAlpha: 0 }, { autoAlpha: 1, ease: "none", duration: 0.35 }, at);
        });
      }, root);

      const refresh = () => ScrollTrigger.refresh();
      root.querySelectorAll("img").forEach((img) => {
        if (!img.complete) img.addEventListener("load", refresh, { once: true });
      });
      refresh();

      cleanup = () => {
        ctx.revert();
        root.style.height = "";
      };
      if (!alive) cleanup();
    })();

    return () => {
      alive = false;
      cleanup();
      html.classList.remove("walk-film", "walk-motion", "walk-ready");
      root.style.height = "";
    };
    // `key` is the photograph list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (images.length < 2) return null;

  return (
    <>
      <h1 className="sr-only">{title}</h1>
      <Link href={backHref} className="walk-back">
        Back
      </Link>
      <div ref={progressRef} className="walk-progress" aria-hidden="true">
        <p data-count>01</p>
        {images.map((image, i) => (
          <span key={`${image.src}-${i}`} data-pip className={i === 0 ? "is-on" : undefined} />
        ))}
      </div>
      <div ref={rootRef} className="walk-scroll">
        <div className="walk-stage" aria-label={`${title} walkthrough`}>
          {images.map((image, i) => (
            <article key={`${image.src}-${i}`} data-panel className="walk-panel">
              <div className="walk-photo">
                <div data-parallax className="walk-parallax">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    data-zoom
                    src={responsiveSrc(image.src, 1600)}
                    srcSet={responsiveSrcSet(image.src)}
                    alt={image.caption || `${title} — ${i + 1}`}
                    className="walk-zoom"
                    sizes="100vw"
                    loading={i === 0 ? "eager" : "lazy"}
                    decoding="async"
                    fetchPriority={i === 0 ? "high" : "low"}
                    draggable={false}
                  />
                </div>
              </div>
              <div className="walk-copy">
                <p data-index className="walk-index">
                  {pad(i + 1)} / {roomLabel(image.caption, title)}
                </p>
                <div className="walk-mask">
                  <h2 data-heading className="walk-heading">
                    {image.caption || title}
                  </h2>
                </div>
                <p data-line className="walk-line">
                  {image.description || title}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function roomLabel(caption, fallback) {
  const clean = (caption || fallback || "Room").replace(/[.\s]+$/g, "").trim();
  if (clean.length <= 22) return clean.toUpperCase();
  return clean.split(/\s+/).slice(0, 2).join(" ").toUpperCase();
}
