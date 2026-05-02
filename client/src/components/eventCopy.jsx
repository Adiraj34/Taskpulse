// Renders an event row as a human sentence + optional body block.
// One place so dashboard, project feed, and task thread all stay consistent.

const STATUS_VERB = {
  todo: 'moved to To-do',
  doing: 'started',
  review: 'sent for review',
  done: 'marked done',
};

export function describeEvent(e) {
  const who = <strong>{e.actor_name}</strong>;
  const p = e.payload || {};

  switch (e.kind) {
    case 'project.created':
      return { line: <>{who} spun up project <em>{p.name}</em>.</> };
    case 'task.created':
      return { line: <>{who} added <em>"{p.title}"</em>.</> };
    case 'task.assigned':
      if (!p.to) return { line: <>{who} unassigned a task.</> };
      return { line: <>{who} assigned a task.</> };
    case 'task.status':
      return { line: <>{who} {STATUS_VERB[p.to] || `set status to ${p.to}`}.</> };
    case 'task.due_changed':
      if (!p.to) return { line: <>{who} cleared a deadline.</> };
      if (!p.from) return { line: <>{who} set a deadline.</> };
      return { line: <>{who} shifted a deadline.</> };
    case 'task.priority':
      return { line: <>{who} changed priority (P{p.from} → P{p.to}).</> };
    case 'task.deleted':
      return { line: <>{who} deleted <em>"{p.title}"</em>.</> };
    case 'task.commented':
      return { line: <>{who} commented.</>, body: p.body };
    default:
      return { line: <>{who} {e.kind.replace('.', ' ')}.</> };
  }
}

// CSS class for the timeline dot color — based on event kind.
export function eventClass(e) {
  return 'evt kind-' + e.kind.replace('.', '-');
}
