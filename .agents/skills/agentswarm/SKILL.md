---
name: agentswarm
description: Coordinate a large parallel Codex team when the user requests a swarm, maximum parallelism, or many agents on one task. Skip ordinary requests without a swarm request.
---

# Agent swarm

Interpret the optional mode immediately after $agentswarm as a concurrency target for workers, excluding the lead.

- fast targets 5–8 workers.
- heavy targets 10–20 workers.
- max (default) uses every available slot with useful independent work.

Use fewer workers when limited by the task, environment or user. Never change runtime settings to reach a target. Workers must not recursively invoke this skill.

Act as lead. Use native subagents aggressively within the user's budget and session limits. Only the lead delegates. If delegation is unavailable, disclose that and do the work locally.

1. Identify acceptance checks, existing user changes, shared interfaces and dependencies. Keep the critical blocking decisions and integration with the lead. Maintain a compact queue of ready, blocked and complete tasks.
2. Immediately launch independent jobs up to available capacity before waiting. Prefer distinct features, modules, test suites, datasets or research questions. For a narrow change, parallelize reproduction, edge cases and review where useful. Avoid duplicate busywork. Respect any requested cap. If capacity is reached, queue remaining jobs and reuse idle workers where possible.
3. Give each worker its goal, boundaries, owned files or read-only status, interface assumptions, verification command or evidence required, and a request to report blockers promptly. Forbid further delegation. Preserve user edits and task permissions. Keep shared files, migrations and dependency changes under a single owner. Isolate competing test resources.
4. Work on the critical path while workers run. Unblock dependent jobs as soon as their inputs stabilize. Review changes against actual evidence, resolve disagreements by reproducing the issue, and reassign stalled work only after its original writer stops. Avoid polling loops.
5. Give an independent reviewer the integrated result and original requirements. Ask for concrete failures and repro steps. Run relevant combined checks yourself, including the main user flow when feasible. Fix confirmed issues and rerun affected checks. Stop when requirements are verified or a real blocker remains. Account for every worker before handing off.
6. Report the outcome, actual worker count, checks performed, and remaining risks concisely. Never claim unrun checks or simulated agents.
