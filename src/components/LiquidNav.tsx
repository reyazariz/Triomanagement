"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Compass,
  LayoutDashboard,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  X,
  ChevronRight,
} from "lucide-react";
import { usePlanData, usePlanExecution, useTheme } from "@/lib/planContext";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Compass },
  { href: "/configure", label: "Configure", icon: SlidersHorizontal },
  { href: "/command-centre", label: "Command Centre", icon: Activity },
  { href: "/dashboard", label: "Event Plan", icon: LayoutDashboard },
];

export function LiquidNav() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { isExecuting } = usePlanExecution();
  const { plan } = usePlanData();
  const [expanded, setExpanded] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-6">
      <nav
        aria-label="Primary navigation"
        className={`liquid-glass mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-3 py-2.5 transition-all duration-300 ${
          scrolled ? "border-[var(--border-hover)] shadow-[var(--shadow-panel-hover)]" : ""
        }`}
      >
        {/* Brand + Liquid Collapse Toggle */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="group flex items-center gap-2.5 rounded-xl px-2 py-1 transition hover:opacity-95"
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] font-mono text-xs font-semibold text-[var(--accent-champagne)] shadow-[inset_0_1px_0_rgba(255,248,235,0.2)] transition-transform duration-200 group-hover:scale-105"
              aria-hidden="true"
            >
              III
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-sm font-semibold tracking-wide text-[var(--text-primary)]">
                TRIAD
              </span>
              <span className="text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)]">
                Agent Trio
              </span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse navigation labels" : "Expand navigation labels"}
            className="btn-secondary hidden items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] md:inline-flex"
            title={expanded ? "Compact nav" : "Expand nav"}
          >
            <ChevronRight
              className={`h-3.5 w-3.5 transition-transform duration-300 ${
                expanded ? "rotate-180" : "rotate-0"
              }`}
            />
          </button>
        </div>

        {/* Desktop Liquid Pill Menu */}
        <div className="hidden items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group relative flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200 active:scale-[0.98] ${
                  active
                    ? "bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)] shadow-[inset_0_0_0_1px_var(--border-strong)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/85 hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                    active ? "scale-105" : "group-hover:-translate-y-0.5 group-hover:scale-105"
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`overflow-hidden whitespace-nowrap transition-all duration-300 ${
                    expanded ? "max-w-[140px] opacity-100" : "max-w-0 opacity-0"
                  }`}
                >
                  {item.label}
                </span>
                {item.href === "/command-centre" && isExecuting && (
                  <span
                    className="h-2 w-2 rounded-full bg-[var(--accent-champagne)] animate-pulse"
                    aria-label="Agents currently running"
                  />
                )}
                {item.href === "/dashboard" && plan && !isExecuting && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-transform duration-200 group-hover:scale-125 ${
                      plan.verificationStatus === "verified"
                        ? "bg-[var(--accent-sage)]"
                        : plan.verificationStatus === "unverified"
                        ? "bg-[var(--accent-red)]"
                        : "bg-[var(--accent-champagne)]"
                    }`}
                    aria-hidden="true"
                  />
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 -bottom-px h-px bg-[var(--accent-champagne)]/70"
                  />
                )}
              </Link>
            );
          })}
        </div>

        {/* Right Controls: Theme Switch + Mobile Menu Button */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="btn-secondary group flex h-9 items-center gap-2 rounded-xl px-3 text-xs font-medium"
          >
            {theme === "dark" ? (
              <>
                <Sun
                  className="h-3.5 w-3.5 text-[var(--accent-champagne)] transition-transform duration-300 group-hover:rotate-45"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon
                  className="h-3.5 w-3.5 text-[var(--accent-champagne)] transition-transform duration-300 group-hover:-rotate-12"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-liquid-drawer"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="btn-secondary flex h-9 w-9 items-center justify-center rounded-xl md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {/* Mobile Responsive Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-liquid-drawer"
          className="liquid-glass mx-auto mt-2 max-w-7xl rounded-2xl p-2 animate-fade-up md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition active:scale-[0.99] ${
                    active
                      ? "bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </span>
                  {active && <span className="text-xs">Active</span>}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
