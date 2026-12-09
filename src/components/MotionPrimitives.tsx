"use client";

import React, { useEffect, useRef, useState } from "react";

function supportsFineHover(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return finePointer && !reducedMotion;
}

interface SpotlightSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  tilt?: boolean;
  maxTiltDeg?: number;
  children: React.ReactNode;
}

/**
 * Interactive card/panel surface that tracks cursor coordinates to illuminate
 * a soft warm radial spotlight and (optionally) applies ultra-restrained 3D tilt
 * strictly on fine-pointer desktop devices.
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
  const [tiltTransform, setTiltTransform] = useState<string>("");

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!supportsFineHover() || !ref.current) return;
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
        setTiltTransform(
          `perspective(1000px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateY(-3px)`
        );
      }
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (tilt) setTiltTransform("");
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`interactive-card ${className}`}
      style={{
        ...style,
        ...(tilt && tiltTransform ? { transform: tiltTransform } : {}),
      }}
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
 * Viewport entrance reveal using IntersectionObserver (triggerOnce).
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
    if (typeof window === "undefined") return;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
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
 * Smooth cubic-out animated counter for numerical metrics.
 * Snaps immediately under prefers-reduced-motion.
 */
export function AnimatedNumber({
  value,
  formatter = (v) => Math.round(v).toLocaleString(),
  durationMs = 520,
  className = "",
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const previousRef = useRef<number>(value);

  useEffect(() => {
    if (typeof window === "undefined") {
      setDisplayValue(value);
      return;
    }

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      previousRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startVal = previousRef.current;
    const delta = value - startVal;
    if (delta === 0) return;

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + delta * eased;
      setDisplayValue(current);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        previousRef.current = value;
        setDisplayValue(value);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return <span className={className}>{formatter(displayValue)}</span>;
}

/**
 * Subtle decorative background orbital geometry that gently reacts to cursor
 * movement on fine-pointer desktops (disabled on touch and reduced-motion).
 */
export function AmbientTriadOrbits() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!supportsFineHover()) return;

    const handleMove = (e: PointerEvent) => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      rafRef.current = requestAnimationFrame(() => {
        if (!containerRef.current) return;
        const tx = (nx * 14).toFixed(2);
        const ty = (ny * 10).toFixed(2);
        containerRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      });
    };

    window.addEventListener("pointermove", handleMove, { passive: true });
    return () => {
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
