"use client";

import React, { useEffect, useRef, useState } from "react";

function checkFineHoverAndMotion(): { fineHover: boolean; reducedMotion: boolean } {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return { fineHover: false, reducedMotion: false };
  }
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  return { fineHover: finePointer && !reducedMotion, reducedMotion };
}

// Shared singleton IntersectionObserver so all RevealSection nodes reuse one observer
const revealCallbacks = new WeakMap<Element, () => void>();
let sharedRevealObserver: IntersectionObserver | null = null;

function getSharedRevealObserver(): IntersectionObserver | null {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
    return null;
  }
  if (!sharedRevealObserver) {
    sharedRevealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const cb = revealCallbacks.get(entry.target);
            if (cb) {
              revealCallbacks.delete(entry.target);
              sharedRevealObserver?.unobserve(entry.target);
              cb();
            }
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
    );
  }
  return sharedRevealObserver;
}

interface SpotlightSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  tilt?: boolean;
  maxTiltDeg?: number;
  children: React.ReactNode;
}

/**
 * Interactive card/panel surface that tracks cursor coordinates to illuminate
 * a soft warm radial spotlight and (optionally) applies ultra-restrained 3D tilt
 * strictly via DOM style mutations inside requestAnimationFrame (zero React re-renders).
 */
export function SpotlightSurface({
  tilt = false,
  maxTiltDeg = 1.6,
  className = "",
  style,
  children,
  ...rest
}: SpotlightSurfaceProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const canHoverRef = useRef<boolean>(false);

  useEffect(() => {
    canHoverRef.current = checkFineHoverAndMotion().fineHover;
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canHoverRef.current || !ref.current) return;
    const clientX = e.clientX;
    const clientY = e.clientY;

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const relX = clientX - rect.left;
      const relY = clientY - rect.top;
      el.style.setProperty("--spot-x", `${relX.toFixed(1)}px`);
      el.style.setProperty("--spot-y", `${relY.toFixed(1)}px`);

      if (tilt && rect.width > 0 && rect.height > 0) {
        const nx = (relX / rect.width - 0.5) * 2;
        const ny = (relY / rect.height - 0.5) * 2;
        const rotY = (nx * maxTiltDeg).toFixed(2);
        const rotX = (-ny * maxTiltDeg).toFixed(2);
        el.style.transform = `perspective(1000px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateY(-3px)`;
      }
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (tilt && ref.current) {
      ref.current.style.transform = "";
    }
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`interactive-card ${className}`}
      style={style}
      {...rest}
    >
      {children}
    </div>
  );
}

interface RevealSectionProps {
  children: React.ReactNode;
  className?: string;
  staggerIndex?: number;
}

/**
 * Viewport entrance reveal backed by a single shared IntersectionObserver.
 * Immediately visible under prefers-reduced-motion or when observer is unavailable.
 */
export function RevealSection({
  children,
  className = "",
  staggerIndex = 0,
}: RevealSectionProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const { reducedMotion } = checkFineHoverAndMotion();
    const observer = getSharedRevealObserver();
    const node = ref.current;

    if (reducedMotion || !observer || !node) {
      setVisible(true);
      return;
    }

    revealCallbacks.set(node, () => setVisible(true));
    observer.observe(node);

    return () => {
      revealCallbacks.delete(node);
      observer.unobserve(node);
    };
  }, []);

  return (
    <div
      ref={ref}
      style={{ "--stagger-index": staggerIndex } as React.CSSProperties}
      className={`reveal-base ${visible ? "reveal-visible" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

interface AnimatedNumberProps {
  value: number;
  formatter?: (val: number) => string;
  durationMs?: number;
  className?: string;
}

/**
 * Smooth cubic-out animated counter updating textContent directly via ref
 * so count-up frames trigger zero React re-renders.
 */
export function AnimatedNumber({
  value,
  formatter = (v) => Math.round(v).toLocaleString(),
  durationMs = 520,
  className = "",
}: AnimatedNumberProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const previousRef = useRef<number>(value);
  const formatterRef = useRef(formatter);
  formatterRef.current = formatter;

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const { reducedMotion } = checkFineHoverAndMotion();
    if (reducedMotion) {
      previousRef.current = value;
      el.textContent = formatterRef.current(value);
      return;
    }

    const startVal = previousRef.current;
    const delta = value - startVal;
    if (delta === 0) {
      el.textContent = formatterRef.current(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + delta * eased;
      if (spanRef.current) {
        spanRef.current.textContent = formatterRef.current(current);
      }
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        previousRef.current = value;
        if (spanRef.current) {
          spanRef.current.textContent = formatterRef.current(value);
        }
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      previousRef.current = value;
    };
  }, [value, durationMs]);

  return (
    <span ref={spanRef} className={className}>
      {formatter(value)}
    </span>
  );
}

/**
 * Subtle decorative background orbital geometry that gently reacts to cursor
 * movement on fine-pointer desktops without triggering layout reads on pointermove.
 */
export function AmbientTriadOrbits() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const viewportRef = useRef<{ w: number; h: number }>({ w: 1280, h: 800 });

  useEffect(() => {
    if (!checkFineHoverAndMotion().fineHover) return;

    const updateViewport = () => {
      viewportRef.current.w = Math.max(1, window.innerWidth);
      viewportRef.current.h = Math.max(1, window.innerHeight);
    };
    updateViewport();

    const handleMove = (e: PointerEvent) => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      const nx = e.clientX / viewportRef.current.w - 0.5;
      const ny = e.clientY / viewportRef.current.h - 0.5;
      rafRef.current = requestAnimationFrame(() => {
        if (!containerRef.current) return;
        const tx = (nx * 14).toFixed(2);
        const ty = (ny * 10).toFixed(2);
        containerRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      });
    };

    window.addEventListener("resize", updateViewport, { passive: true });
    window.addEventListener("pointermove", handleMove, { passive: true });
    return () => {
      window.removeEventListener("resize", updateViewport);
      window.removeEventListener("pointermove", handleMove);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 transition-transform duration-300 ease-out sm:h-[420px] sm:w-[420px]"
    >
      <svg viewBox="0 0 320 320" className="h-full w-full opacity-45">
        <circle
          cx="160"
          cy="160"
          r="138"
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth="1"
          strokeDasharray="6 8"
        />
        <circle
          cx="160"
          cy="160"
          r="96"
          fill="none"
          stroke="var(--accent-sage)"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        <circle
          cx="160"
          cy="160"
          r="54"
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="1"
        />
        <circle cx="160" cy="22" r="3" fill="var(--accent-champagne)" />
        <circle cx="243" cy="208" r="3" fill="var(--accent-sage)" />
        <circle cx="77" cy="208" r="3" fill="var(--accent-red)" />
      </svg>
    </div>
  );
}
