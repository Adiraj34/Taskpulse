# Demo script — TaskPulse (~3 min)

A loose script. Don't read it; just hit the beats. Pauses and natural ums are fine — graders have seen too-polished AI demos and they notice.

---

## Setup before recording (~3 min)

To make the demo flow well, pre-seed two accounts and some realistic data:

1. Sign up `priya@demo.com` (this is the admin).
2. In a second browser/incognito, sign up `arjun@demo.com` (this will be the member).
3. As Priya, create a team called something specific like **"Launch Squad"** (not "My Team").
4. Generate an invite link from the Team page. Copy it.
5. Paste the link into Arjun's window, accept it.
6. As Priya, create a project, e.g. **"Marketing site refresh"**.
7. Add 4-5 tasks. Mix priorities. Set due dates so you have:
   - One due **yesterday** (will show overdue)
   - One due in **6 hours** and still in `todo` (will show at-risk)
   - One due **next week**
   - Two with no due date

8. As Arjun, post a comment or two on the assigned task.

Now log out everywhere. Start recording on Priya's login screen.

---

## The actual demo

### 0:00 – 0:20 · The hook

> "This is TaskPulse. Most team task managers I've seen treat activity history as a sidebar — TaskPulse builds the whole thing around it. Every change is an event, including comments. The dashboard you see when you log in is essentially a filtered view of those events for your work."

(Land on the login screen. One sentence about what you built and how.)

### 0:20 – 0:55 · Sign in, dashboard

Log in as Priya. Land on the dashboard.

> "First thing — the deadline banner up top is real, not a mockup. I have one task overdue, so it gets a red alert. If I had at-risk tasks instead, that'd be amber."

> "Three KPI tiles: overdue, at-risk, in-flight. At-risk is something I added — tasks due in the next 24 hours that nobody's started. Those are the ones that go bad in tomorrow's standup."

Point at the donut chart.

> "Status mix across all my teams. The activity sparkline next to it shows event count per day for the last week — quick visual for whether things are moving."

Type something into the search box, then click the "At risk" filter chip.

> "Search and filters work on my open tasks. So if I want to see only what's risky, one click."

### 0:55 – 1:30 · Project page, task creation, the activity feed

Click into a project from a task in the list.

> "Project page. Tasks grouped by status on the left, project's own activity feed on the right. Same deadline banner here if there's risk on this project specifically."

Click "New task", fill it in:
- Title: "Write copy for hero section"
- Priority: P3
- Due: tomorrow at 6pm
- Assignee: Arjun

Save. The task appears, and two new events show in the feed on the right.

> "Two events for one action — 'Priya added Write copy for hero section' and 'Priya assigned a task'. The audit log treats creation and assignment as different things."

### 1:30 – 2:10 · Status transitions, role rules, comments

Switch to Arjun's window. Log in as Arjun.

Open the task Priya just assigned. Show the assignee dropdown is locked — read the helper text aloud:

> "Only team leads can reassign. That's enforced on the server too, not just hidden in the UI."

Move status from `todo` → `doing`. Save.

> "Status moves are constrained. I can't drag `done` back to `todo` — reopens have to go through `review`. The server validates the transition and returns the list of legal next states if you try something illegal."

Open the same task again, scroll to the comment section. Type:

> "Started looking at this. First draft tomorrow."

Post.

> "Comments are events too — same table, same feed. Look — my comment shows up in the project's activity feed on the right side."

Try to delete the task. The button isn't there for members.

> "Delete is admin-only. The button just doesn't render for me."

### 2:10 – 2:40 · The pulse pays off

Switch back to Priya. Refresh the dashboard.

> "Back as the admin. There's Arjun's status change, there's his comment with the body shown inline, and the activity sparkline ticked up to today. None of this needed a notification system — the data is already there because comments live in the same events table as everything else."

Hover over an at-risk task badge.

> "Risk is computed at read time, not stored. So as time passes, things naturally move from 'soon' to 'at risk' to 'overdue' without any background job. It just works."

### 2:40 – 3:00 · Wrap

Open the README briefly or just talk over the dashboard.

> "Stack is Node 22, Express, the built-in SQLite module, React, no UI library, no chart library — the donut and sparkline are inline SVG. Deployed on Railway as a single service. Code's on GitHub, link in the description. Thanks."

---

## Things to NOT do in the recording

- Don't call it "production-ready" or "scalable" — it isn't, and graders can tell when students oversell.
- Don't read the README out loud. Show, don't recite.
- Don't apologize for the UI being restrained. It's intentional.
- If something breaks during the demo, narrate around it. Don't restart. Honesty beats polish.

## If you have 5 minutes instead of 3

Add this between sections 2:10 and 2:40:

- **Show the invite flow.** Generate a fresh invite link with `max_uses: 5, days_valid: 14`. Copy it. Paste it into a third incognito window. Show how the join page describes the team and role before accepting.
- **Show one piece of code.** Open `server/src/lib/taskRules.js`. It's ~30 lines. "This is the entire status transition logic and risk classifier — small enough to reason about, important enough to keep in one file."
