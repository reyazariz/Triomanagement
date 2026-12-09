"use client";

import React, { useState } from "react";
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
import { usePlan } from "@/lib/planContext";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Compass },
  { href: "/configure", label: "Configure", icon: SlidersHorizontal },
  { href: "/command-centre", label: "Command Centre", icon: Activity },
  { href: "/dashboard", label: "Event Plan", icon: LayoutDashboard },
];

export function LiquidNav() {
  const pathname = usePathname();
  const { theme, toggleTheme, isExecuting, plan } = usePlan();
  const [expanded, setExpanded] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-6">
      <nav
        aria-label="Primary navigation"
        className="liquid-glass mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-3 py-2.5 transition-all duration-300"
      >
        {/* Brand + Liquid Collapse Toggle */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl px-2 py-1 transition hover:opacity-90"
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] font-mono text-xs font-semibold text-[var(--accent-champagne)]"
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
            className="hidden items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] md:inline-flex"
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
        <div className="hidden items-center gap-1 rounded-xl bg-[var(--bg-surface)]/70 p-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200 ${
                  active
                    ? "bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)] shadow-[inset_0_0_0_1px_var(--border-strong)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/70 hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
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
                    className={`h-1.5 w-1.5 rounded-full ${
                      plan.verificationStatus === "verified"
                        ? "bg-[var(--accent-sage)]"
                        : plan.verificationStatus === "unverified"
                        ? "bg-[var(--accent-red)]"
                        : "bg-[var(--accent-champagne)]"
                    }`}
                    aria-hidden="true"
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
            className="flex h-9 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[var(--accent-champagne)]" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[var(--accent-champagne)]" aria-hidden="true" />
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
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {/* Mobile Responsive Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-liquid-drawer"
          className="liquid-glass mx-auto mt-2 max-w-7xl rounded-2xl p-2 md:hidden"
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
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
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
