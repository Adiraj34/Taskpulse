// Status transition graph.
//
//   todo   -> doing
//   doing  -> todo, review
//   review -> doing, done
//   done   -> review            (reopens go through review, not back to todo)
//
// 'done -> todo' is almost always a mistake (mis-click); routing reopens
// through review keeps the activity feed honest about what happened.

const NEXT = {
  todo:   new Set(['doing']),
  doing:  new Set(['todo', 'review']),
  review: new Set(['doing', 'done']),
  done:   new Set(['review']),
};

export function canTransition(from, to) {
  if (from === to) return false;
  return NEXT[from]?.has(to) ?? false;
}

export function transitionError(from, to) {
  if (from === to) return `Task is already ${from}.`;
  if (!NEXT[from]) return `Unknown current status: ${from}.`;
  return `Can't move task from "${from}" to "${to}". ` +
         `Allowed next states: ${[...NEXT[from]].join(', ') || 'none'}.`;
}

// Risk buckets used by the dashboard and the project board pills.
//   overdue  — past due, not done
//   at_risk  — due in <= 24h, still in 'todo' (nobody started it yet)
//   soon     — due in <= 72h, any open status
//   on_track — anything else
//
// Tweaked from the previous version: the 'soon' bucket is new and gives
// the dashboard banner something to count besides "overdue or at risk".
export function riskFor(task, now = new Date()) {
  if (task.status === 'done' || !task.due_at) return 'on_track';
  // SQLite stores dates as 'YYYY-MM-DD HH:MM:SS' (UTC). Append 'Z' for parsing.
  const dueRaw = task.due_at.includes('T') ? task.due_at : task.due_at.replace(' ', 'T') + 'Z';
  const due = new Date(dueRaw);
  if (isNaN(due)) return 'on_track';
  if (due < now) return 'overdue';
  const hoursLeft = (due - now) / 36e5;
  if (hoursLeft <= 24 && task.status === 'todo') return 'at_risk';
  if (hoursLeft <= 72) return 'soon';
  return 'on_track';
}
