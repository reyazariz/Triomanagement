"use client";

import React, { useMemo, useState } from "react";
import { Check, Edit3, Plus, X } from "lucide-react";
import { ChecklistItem, Priority } from "@/lib/schemas";
import { HoldToDeleteButton } from "@/components/HoldToDeleteButton";

interface ChecklistSectionProps {
  items: ChecklistItem[];
  defaultDueDate: string;
  onToggle: (id: string) => void;
  onUpdate: (id: string, patch: Partial<ChecklistItem>) => void;
  onAdd: (item: Omit<ChecklistItem, "id">) => void;
  onDelete: (id: string) => void;
}

export function ChecklistSection({
  items,
  defaultDueDate,
  onToggle,
  onUpdate,
  onAdd,
  onDelete,
}: ChecklistSectionProps) {
  const [priorityFilter, setPriorityFilter] = useState<"all" | Priority>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "done">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDue, setEditDue] = useState("");

  const [addingOpen, setAddingOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newOwner, setNewOwner] = useState("Event Lead");
  const [newPriority, setNewPriority] = useState<Priority>("medium");

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (priorityFilter !== "all" && item.priority !== priorityFilter) return false;
      if (statusFilter === "pending" && item.completed) return false;
      if (statusFilter === "done" && !item.completed) return false;
      return true;
    });
  }, [items, priorityFilter, statusFilter]);

  const completedCount = useMemo(
    () => items.filter((i) => i.completed).length,
    [items]
  );

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 3 || newDesc.trim().length < 10) return;
    onAdd({
      taskId: `CUSTOM-${Date.now().toString(36)}`,
      title: newTitle.trim(),
      description: newDesc.trim(),
      priority: newPriority,
      owner: newOwner.trim() || "Event Lead",
      dueDate: defaultDueDate,
      completed: false,
      dependencies: [],
      category: "Custom",
    });
    setNewTitle("");
    setNewDesc("");
    setAddingOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Filter & Progress Controls */}
      <div className="solid-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="filter-priority" className="sr-only">
              Filter by priority
            </label>
            <select
              id="filter-priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as "all" | Priority)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-status" className="sr-only">
              Filter by completion status
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "pending" | "done")
              }
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="done">Completed</option>
            </select>
          </div>

          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {completedCount}/{items.length} completed
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAddingOpen(true)}
          className="btn-primary group inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
        >
          <Plus
            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90"
            aria-hidden="true"
          />
          <span>Add Task</span>
        </button>
      </div>

      {/* Checklist Cards */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <p className="surface-card rounded-2xl p-6 text-center text-sm text-[var(--text-secondary)]">
            No tasks match the active filter.
          </p>
        ) : (
          filtered.map((item) => {
            const isEditing = editingId === item.id;
            const priorityBadge =
              item.priority === "critical"
                ? "border-[var(--accent-red)]/40 bg-[var(--accent-red-soft)] text-[var(--accent-red)]"
                : item.priority === "high"
                ? "border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]";

            return (
              <article
                key={item.id}
                className="solid-panel card-lift flex flex-col justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={item.completed}
                    aria-label={`Mark "${item.title}" as ${
                      item.completed ? "incomplete" : "complete"
                    }`}
                    onClick={() => onToggle(item.id)}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                      item.completed
                        ? "border-[var(--accent-sage)] bg-[var(--accent-sage)] text-[#151413]"
                        : "border-[var(--border-strong)] bg-[var(--bg-surface)]"
                    }`}
                  >
                    {item.completed && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>

                  <div className="space-y-1">
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-sm text-[var(--text-primary)]"
                        />
                        <input
                          type="date"
                          value={editDue}
                          onChange={(e) => setEditDue(e.target.value)}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editTitle.trim().length >= 3) {
                              onUpdate(item.id, {
                                title: editTitle.trim(),
                                dueDate: editDue || item.dueDate,
                              });
                            }
                            setEditingId(null);
                          }}
                          className="rounded-lg bg-[var(--accent-sage)] px-2.5 py-1 text-xs font-semibold text-[#151413]"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`text-sm font-semibold ${
                            item.completed
                              ? "line-through text-[var(--text-muted)]"
                              : "text-[var(--text-primary)]"
                          }`}
                        >
                          {item.title}
                        </h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase ${priorityBadge}`}
                        >
                          {item.priority}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          Due {item.dueDate}
                        </span>
                      </div>
                    )}

                    <p className="text-xs text-[var(--text-secondary)]">{item.description}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Owner: {item.owner}
                      {item.dependencies.length > 0 &&
                        ` · Depends on: ${item.dependencies.join(", ")}`}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(item.id);
                      setEditTitle(item.title);
                      setEditDue(item.dueDate);
                    }}
                    aria-label={`Edit ${item.title}`}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <HoldToDeleteButton
                    itemLabel={item.title}
                    onDelete={() => onDelete(item.id)}
                  />
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Add Task Modal */}
      {addingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-task-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleAddTask}
            className="solid-panel w-full max-w-md space-y-4 rounded-2xl p-6 animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <h3
                id="add-task-heading"
                className="text-lg font-semibold text-[var(--text-primary)]"
              >
                Add Actionable Task
              </h3>
              <button
                type="button"
                onClick={() => setAddingOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Title (min 3 chars)
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Meaningful Description (min 10 chars)
              </label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Owner
                </label>
                <input
                  type="text"
                  value={newOwner}
                  onChange={(e) => setNewOwner(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Priority
                </label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as Priority)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddingOpen(false)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--accent-champagne)] px-4 py-2 text-xs font-semibold text-[#151413]"
              >
                Add to Checklist
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
