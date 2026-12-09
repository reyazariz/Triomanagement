import type { Metadata } from "next";
import "./globals.css";
import { PlanProvider } from "@/lib/planContext";
import { LiquidNav } from "@/components/LiquidNav";
import { ToastRegion } from "@/components/ToastRegion";

export const metadata: Metadata = {
  title: "TRIAD — The Agent Trio | Multi-Agent AI Event Planner",
  description:
    "Three collaborating AI agents — Mastermind, Workhorse, and Devil's Advocate — plan, compute, and adversarially verify your event.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <PlanProvider>
          <div className="ambient-canvas" aria-hidden="true" />
          <div className="relative z-10 flex min-h-screen flex-col">
            <LiquidNav />
            <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-20 pt-24 sm:px-6 lg:px-8">
              {children}
            </main>
            <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 py-6 text-xs text-[var(--text-secondary)]">
              <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
                <p className="font-medium text-[var(--text-primary)]">
                  TRIAD — The Agent Trio
                </p>
                <p>
                  Mastermind · Workhorse · Devil&apos;s Advocate — Deterministic Verification First
                </p>
              </div>
            </footer>
          </div>
          <ToastRegion />
        </PlanProvider>
      </body>
    </html>
  );
}
