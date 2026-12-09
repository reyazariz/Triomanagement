"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Clock, Edit3, MapPin, User, X } from "lucide-react";
import { ScheduleActivity } from "@/lib/schemas";

interface ScheduleSectionProps {
  schedule: ScheduleActivity[];
  conflicts: { activityA: string; activityB: string; overlapWindow: string }[];
  onUpdateActivity: (id: string, patch: Partial<ScheduleActivity>) => void;
}

export function ScheduleSection({
  schedule,
  conflicts,
  onUpdateActivity,
}: ScheduleSectionProps) {
  const [editing, setEditing] = useState<ScheduleActivity | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formStart, setFormStart] = useState("");
  const [formEnd, setFormEnd] = useState("");
  const [formLocation, setFormLocation] = useState("");

  const openEditor = (act: ScheduleActivity) => {
    setEditing(act);
    setFormTitle(act.title);
    setFormStart(act.startTime);
    setFormEnd(act.endTime);
    setFormLocation(act.location);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (formEnd <= formStart) return;
    onUpdateActivity(editing.id, {
      title: formTitle.trim() || editing.title,
      startTime: formStart,
      endTime: formEnd,
      location: formLocation.trim() || editing.location,
    });
    setEditing(null);
  };

  const sorted = useMemo(
    () => [...schedule].sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [schedule]
  );

  return (
    <div className="space-y-5">
      {conflicts.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[var(--accent-red)]/45 bg-[var(--accent-red-soft)] p-4 text-xs text-[var(--accent-red)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Schedule Conflict Detected</p>
            <ul className="mt-1 space-y-1">
              {conflicts.map((c, idx) => (
                <li key={idx}>
                  &ldquo;{c.activityA}&rdquo; overlaps &ldquo;{c.activityB}&rdquo; (
                  {c.overlapWindow})
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {sorted.map((act) => (
          <article
            key={act.id}
            className="solid-panel card-lift group flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="shrink-0 rounded-xl border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] px-3.5 py-2 text-center font-mono">
                <p className="text-xs font-semibold text-[var(--accent-champagne)]">
                  {act.startTime} – {act.endTime}
                </p>
                <p className="mt-0.5 flex items-center justify-center gap-1 text-[11px] text-[var(--text-secondary)]">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {act.durationMinutes} min
                </p>
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    {act.title}
                  </h3>
                  <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                    {act.category}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {act.description}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {act.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    {act.owner}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openEditor(act)}
              className="btn-secondary group/btn inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl px-3 py-1.5 text-xs font-medium sm:self-center"
            >
              <Edit3
                className="h-3.5 w-3.5 text-[var(--accent-champagne)] transition-transform duration-200 group-hover/btn:scale-110"
                aria-hidden="true"
              />
              <span>Edit Slot</span>
            </button>
          </article>
        ))}
      </div>

      {/* Smooth Edit Activity Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-schedule-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSave}
            className="solid-panel w-full max-w-md space-y-4 rounded-2xl p-6 animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <h3
                id="edit-schedule-title"
                className="text-lg font-semibold text-[var(--text-primary)]"
              >
                Edit Schedule Slot
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Activity Title
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Start Time (HH:MM)
                </label>
                <input
                  type="time"
                  value={formStart}
                  onChange={(e) => setFormStart(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  End Time (HH:MM)
                </label>
                <input
                  type="time"
                  value={formEnd}
                  onChange={(e) => setFormEnd(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>
            {formEnd <= formStart && (
              <p className="text-xs text-[var(--accent-red)]">
                End time must be strictly after start time.
              </p>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Location
              </label>
              <input
                type="text"
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formEnd <= formStart}
                className="rounded-xl bg-[var(--accent-champagne)] px-4 py-2 text-xs font-semibold text-[#151413] disabled:opacity-50"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
