import { useEffect, useState } from 'react';
import { api, dateForInput, timeAgo } from '../lib/api.js';
import { describeEvent, eventClass } from './eventCopy.jsx';

// Mirrors the server's transition graph so we can hide invalid options.
// The server still enforces the same rule.
const NEXT_STATES = {
  todo:   ['todo', 'doing'],
  doing:  ['todo', 'doing', 'review'],
  review: ['doing', 'review', 'done'],
  done:   ['done', 'review'],
};

export function TaskModal({ task, projectId, members, isAdmin, currentUserId, onClose, onSaved }) {
  const isNew = !task;
  const [form, setForm] = useState(() => ({
    title:       task?.title || '',
    details:     task?.details || '',
    status:      task?.status || 'todo',
    priority:    task?.priority || 2,
    assignee_id: task?.assignee_id ?? '',
    due_at:      dateForInput(task?.due_at),
  }));
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  // Comment thread state — only loads if we're editing an existing task.
  const [thread, setThread] = useState(null);
  const [comment, setComment] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (isNew) return;
    api.get(`/api/tasks/${task.id}/feed`).then(d => setThread(d.feed)).catch(() => {});
  }, [isNew, task?.id]);

  // Permission flags for this user/task combo.
  const canEditStatus = !isNew && (isAdmin || task.assignee_id === currentUserId);
  const canPickAssignee = isAdmin;
  const newTaskAssigneeOptions = isAdmin
    ? members
    : members.filter(m => m.id === currentUserId);

  const allowedStatuses = isNew ? ['todo'] : NEXT_STATES[task.status] || [task.status];

  async function save(e) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const due = form.due_at ? new Date(form.due_at).toISOString() : null;
      if (isNew) {
        await api.post('/api/tasks', {
          project_id: projectId,
          title: form.title,
          details: form.details,
          priority: Number(form.priority),
          assignee_id: form.assignee_id ? Number(form.assignee_id) : null,
          due_at: due,
        });
      } else {
        const patch = {
          title: form.title,
          details: form.details,
          priority: Number(form.priority),
          due_at: due,
        };
        if (canPickAssignee) {
          patch.assignee_id = form.assignee_id ? Number(form.assignee_id) : null;
        }
        if (canEditStatus && form.status !== task.status) {
          patch.status = form.status;
        }
        await api.patch(`/api/tasks/${task.id}`, patch);
      }
      onSaved();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function postComment(e) {
    e.preventDefault();
    if (!comment.trim()) return;
    setPosting(true);
    try {
      await api.post(`/api/tasks/${task.id}/comments`, { body: comment.trim() });
      setComment('');
      const d = await api.get(`/api/tasks/${task.id}/feed`);
      setThread(d.feed);
    } catch (e) {
      setErr(e.message);
    } finally {
      setPosting(false);
    }
  }

  async function remove() {
    if (!confirm('Delete this task?')) return;
    setBusy(true);
    try {
      await api.del(`/api/tasks/${task.id}`);
      onSaved();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <form className="stack" onSubmit={save}>
          <div className="spread">
            <h2 style={{ margin: 0 }}>{isNew ? 'New task' : 'Task details'}</h2>
            {!isNew && (
              <span className="tag">#{task.id}</span>
            )}
          </div>

          {err && <div className="err">{err}</div>}

          <div>
            <label>Title</label>
            <input
              value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              placeholder="What needs doing?"
              autoFocus={isNew}
            />
          </div>

          <div>
            <label>Notes (optional)</label>
            <textarea
              rows={3}
              value={form.details}
              onChange={e => setForm({ ...form, details: e.target.value })}
              placeholder="Context, links, acceptance criteria…"
            />
          </div>

          <div className="row-w">
            <div style={{ flex: 1, minWidth: 130 }}>
              <label>Priority</label>
              <select
                value={form.priority}
                onChange={e => setForm({ ...form, priority: e.target.value })}
              >
                <option value={1}>P1 · low</option>
                <option value={2}>P2 · normal</option>
                <option value={3}>P3 · high</option>
                <option value={4}>P4 · urgent</option>
              </select>
            </div>

            <div style={{ flex: 1, minWidth: 180 }}>
              <label>Due</label>
              <input
                type="datetime-local"
                value={form.due_at}
                onChange={e => setForm({ ...form, due_at: e.target.value })}
              />
            </div>
          </div>

          <div className="row-w">
            <div style={{ flex: 1, minWidth: 150 }}>
              <label>Assignee</label>
              <select
                disabled={!isNew && !canPickAssignee}
                value={form.assignee_id ?? ''}
                onChange={e => setForm({ ...form, assignee_id: e.target.value })}
              >
                <option value="">— unassigned —</option>
                {(isNew ? newTaskAssigneeOptions : members).map(m => (
                  <option key={m.id} value={m.id}>
                    {m.display_name}{m.id === currentUserId ? ' (you)' : ''}
                  </option>
                ))}
              </select>
              {!isNew && !canPickAssignee && (
                <div className="tiny muted" style={{ marginTop: 4 }}>
                  Only team admins can reassign.
                </div>
              )}
            </div>

            <div style={{ flex: 1, minWidth: 150 }}>
              <label>Status</label>
              <select
                disabled={isNew || !canEditStatus}
                value={form.status}
                onChange={e => setForm({ ...form, status: e.target.value })}
              >
                {allowedStatuses.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              {!isNew && !canEditStatus && (
                <div className="tiny muted" style={{ marginTop: 4 }}>
                  Only the assignee or an admin can change status.
                </div>
              )}
            </div>
          </div>

          <div className="spread" style={{ marginTop: 8 }}>
            <div>
              {!isNew && isAdmin && (
                <button type="button" className="danger" onClick={remove} disabled={busy}>
                  Delete
                </button>
              )}
            </div>
            <div className="row">
              <button type="button" className="ghost" onClick={onClose}>Cancel</button>
              <button className="lime" disabled={busy}>
                {busy ? '…' : isNew ? 'Create' : 'Save'}
              </button>
            </div>
          </div>
        </form>

        {/* Comment thread — only shows for existing tasks */}
        {!isNew && (
          <div className="thread">
            <h3 style={{ marginBottom: 12 }}>
              History
              {thread && <span className="muted tiny" style={{ marginLeft: 8 }}>· {thread.length} event{thread.length === 1 ? '' : 's'}</span>}
            </h3>

            {thread === null ? (
              <div className="skeleton sk-line" />
            ) : thread.length === 0 ? (
              <div className="tiny muted">No events yet.</div>
            ) : (
              <div className="feed" style={{ marginBottom: 18 }}>
                {thread.map(e => {
                  const { line, body } = describeEvent(e);
                  return (
                    <div className={eventClass(e)} key={e.id}>
                      <div className="when">{timeAgo(e.created_at)}</div>
                      <div className="what">{line}</div>
                      {body && <div className="body">{body}</div>}
                    </div>
                  );
                })}
              </div>
            )}

            <form className="comment-form" onSubmit={postComment}>
              <label>Add a comment</label>
              <textarea
                rows={2}
                value={comment}
                onChange={e => setComment(e.target.value)}
                placeholder="Notes, blockers, hand-offs…"
              />
              <div className="right">
                <button className="lime tiny" disabled={posting || !comment.trim()}>
                  {posting ? 'Posting…' : 'Post'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
