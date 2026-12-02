"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { responsiveSrcSet } from "@/lib/responsiveImage";

/**
 * Pinned-feeling fullscreen crossfade. The photographs stay fixed and the
 * page scroll drives the fade. GSAP and Lenis run only on this page.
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
    if (reduce) {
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
      const { default: Lenis } = await import("lenis");
      if (!alive) return;

      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ autoRaf: false });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const ctx = gsap.context(() => {
        const slides = gsap.utils.toArray("[data-panel]", root);
        const parallax = gsap.utils.toArray("[data-parallax]", root);
        const zooms = gsap.utils.toArray("[data-zoom]", root);
        const headings = gsap.utils.toArray("[data-heading]", root);
        const lines = gsap.utils.toArray("[data-line]", root);
        const indexes = gsap.utils.toArray("[data-index]", root);
        const n = slides.length;

        gsap.set(slides, { autoAlpha: 0 });
        gsap.set(slides[0], { autoAlpha: 1 });
        gsap.set(zooms, { scale: 1.1 });
        gsap.set(zooms[0], { scale: 1 });
        gsap.set(headings, { y: 0 });
        gsap.set(headings.slice(1), { yPercent: 100 });
        gsap.set(lines, { autoAlpha: 0 });
        gsap.set(indexes, { autoAlpha: 0 });
        gsap.set(indexes[0], { autoAlpha: 1 });
        gsap.set(lines[0], { autoAlpha: 1 });
        html.classList.add("walk-ready");

        gsap.fromTo(
          headings[0],
          { y: 0, yPercent: 100 },
          { y: 0, yPercent: 0, duration: 0.9, ease: "power3.out" },
        );

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: "bottom bottom",
            scrub: true,
            invalidateOnRefresh: true,
            onUpdate(self) {
              showIndex(Math.min(n - 1, Math.round(self.progress * (n - 1))));
            },
          },
        });

        slides.forEach((_, i) => {
          tl.fromTo(
            parallax[i],
            { yPercent: 6 },
            { yPercent: -6, ease: "none", duration: 1 },
            i,
          );
          if (i === n - 1) return;
          const at = i + 0.48;
          tl.to(indexes[i], { autoAlpha: 0, duration: 0.15 }, at);
          tl.to(lines[i], { autoAlpha: 0, duration: 0.15 }, at);
          tl.to(headings[i], { autoAlpha: 0, duration: 0.15 }, at);
          tl.to(zooms[i], { scale: 1.1, ease: "none", duration: 0.4 }, at);
          tl.to(slides[i], { autoAlpha: 0, ease: "none", duration: 0.4 }, at);
          tl.fromTo(zooms[i + 1], { scale: 1.1 }, { scale: 1, ease: "none", duration: 0.4 }, at);
          tl.fromTo(slides[i + 1], { autoAlpha: 0 }, { autoAlpha: 1, ease: "none", duration: 0.4 }, at);
          tl.fromTo(
            headings[i + 1],
            { y: 0, yPercent: 100, autoAlpha: 1 },
            { y: 0, yPercent: 0, autoAlpha: 1, ease: "power3.out", duration: 0.32 },
            at + 0.08,
          );
          tl.to(indexes[i + 1], { autoAlpha: 1, duration: 0.2 }, at + 0.28);
          tl.to(lines[i + 1], { autoAlpha: 1, duration: 0.2 }, at + 0.36);
        });
      }, root);

      const refresh = () => ScrollTrigger.refresh();
      root.querySelectorAll("img").forEach((img) => {
        if (!img.complete) img.addEventListener("load", refresh, { once: true });
      });
      refresh();

      cleanup = () => {
        ctx.revert();
        lenis.destroy();
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33);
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
                    src={image.src}
                    srcSet={responsiveSrcSet(image.src)}
                    alt={image.caption || `${title} — ${i + 1}`}
                    className="walk-zoom"
                    sizes="100vw"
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
