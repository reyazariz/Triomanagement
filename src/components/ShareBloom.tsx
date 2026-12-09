"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, FileDown, Share2, X } from "lucide-react";
import { VerifiedEventPlan } from "@/lib/schemas";
import { encodeShareToken } from "@/lib/sharePlan";
import { useToast } from "@/lib/planContext";

interface ShareBloomProps {
  plan: VerifiedEventPlan;
}

/**
 * Animated radial/expanding Share Bloom menu.
 * Generates sanitized public links (stripping private organizer notes),
 * copies to clipboard, exports JSON summary, or invokes Web Share API.
 */
export function ShareBloom({ plan }: ShareBloomProps) {
  const { pushToast } = useToast();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const getPublicShareUrl = () => {
    const token = encodeShareToken(plan);
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/dashboard?shared=${token}`;
  };

  const handleCopyLink = async () => {
    const url = getPublicShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2200);
      pushToast({
        type: "success",
        title: "Public plan link copied",
        description: "Private organizer notes were omitted from the shareable snapshot.",
      });
    } catch {
      pushToast({
        type: "error",
        title: "Clipboard unavailable",
        description: "Please grant clipboard permission or use JSON export.",
      });
    }
  };

  const handleNativeShare = async () => {
    const url = getPublicShareUrl();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `TRIAD Event Plan — ${plan.input.eventDate}`,
          text: `Verified event plan for ${plan.input.guestCount} guests.`,
          url,
        });
        setOpen(false);
      } catch {
        // User cancelled native share sheet
      }
    } else {
      await handleCopyLink();
    }
  };

  const handleExportJson = () => {
    const safeExport = {
      id: plan.id,
      eventType: plan.input.eventType,
      eventDate: plan.input.eventDate,
      guestCount: plan.input.guestCount,
      totalBudget: plan.input.totalBudget,
      currency: plan.input.currency,
      verificationStatus: plan.verificationStatus,
      schedule: plan.workhorse.schedule,
      budgetBreakdown: plan.workhorse.budgetBreakdown,
      checklist: plan.workhorse.checklist,
      risks: plan.audit.risks,
    };
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${plan.id.toLowerCase()}-plan.json`;
    link.click();
    URL.revokeObjectURL(url);
    pushToast({
      type: "info",
      title: "Sanitized JSON exported",
      description: "Downloaded plan without private organizer notes.",
    });
  };

  return (
    <div className="relative inline-flex items-center">
      {/* Expanding Bloom Petals */}
      <div
        className={`flex items-center gap-1.5 overflow-hidden transition-all duration-300 ${
          open
            ? "mr-2 max-w-[360px] opacity-100 translate-x-0"
            : "mr-0 max-w-0 opacity-0 translate-x-3 pointer-events-none"
        }`}
        aria-hidden={!open}
      >
        <button
          type="button"
          onClick={handleCopyLink}
          tabIndex={open ? 0 : -1}
          style={{ transitionDelay: open ? "40ms" : "0ms" }}
          className="btn-secondary group inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium"
        >
          {copied ? (
            <Check
              className="h-3.5 w-3.5 text-[var(--accent-sage)] transition-transform duration-200 scale-110"
              aria-hidden="true"
            />
          ) : (
            <Copy
              className="h-3.5 w-3.5 text-[var(--accent-champagne)] transition-transform duration-200 group-hover:scale-110"
              aria-hidden="true"
            />
          )}
          {copied ? "Copied" : "Copy Link"}
        </button>

        <button
          type="button"
          onClick={handleNativeShare}
          tabIndex={open ? 0 : -1}
          style={{ transitionDelay: open ? "90ms" : "0ms" }}
          className="btn-secondary group inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium"
        >
          <Share2
            className="h-3.5 w-3.5 text-[var(--accent-champagne)] transition-transform duration-200 group-hover:scale-110"
            aria-hidden="true"
          />
          Share
        </button>

        <button
          type="button"
          onClick={handleExportJson}
          tabIndex={open ? 0 : -1}
          style={{ transitionDelay: open ? "140ms" : "0ms" }}
          className="btn-secondary group inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium"
        >
          <FileDown
            className="h-3.5 w-3.5 text-[var(--accent-sage)] transition-transform duration-200 group-hover:translate-y-0.5"
            aria-hidden="true"
          />
          Export
        </button>
      </div>

      {/* Bloom Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Close share options" : "Open Share Bloom options"}
        className={`group inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-300 active:scale-[0.98] ${
          open
            ? "border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)] shadow-[0_0_20px_var(--accent-champagne-glow)]"
            : "btn-secondary"
        }`}
      >
        {open ? (
          <X className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" aria-hidden="true" />
        ) : (
          <Share2 className="h-3.5 w-3.5 text-[var(--accent-champagne)] transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
        )}
        <span>Share Bloom</span>
      </button>
    </div>
  );
}
