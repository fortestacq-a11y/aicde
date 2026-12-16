# AI Agent — Dependency Install Log

Running log of every package installed while building the native AICDE AI
agent. Rules are defined in [`docs/AI_AGENT_SPEC.md`](AI_AGENT_SPEC.md) §1.

## Ruleset

| Scope | Allowed? | Notes |
|---|---|---|
| `backend/` Python packages | ✅ Yes | Must be pinned in `backend/requirements.txt` and logged below. |
| `frontend/` npm packages | ❌ No | Zero new entries in `frontend/package.json`. Everything ships on the existing dependency set. |
| Container images / services | ✅ Yes | **Podman only.** Never Docker. |
| Global system packages | ❌ No | Don't `apt`/`dnf`/`pipx` anything for this work. |

## Current state

Nothing installed yet. This section stays empty until the first server-side
dependency is actually required.

## Backend packages

| Package | Version | Why it's needed | Imported by |
|---|---|---|---|
| _(none yet)_ | | | |

## Container images

| Image | Tag | Why it's needed | Started with |
|---|---|---|---|
| _(none yet)_ | | | |

## Notes

- Prefer the standard library. Only reach for a package when the agent needs
  something the backend genuinely cannot do without it (e.g. an SSE proxy to a
  non-browser-reachable LLM endpoint, or a streaming parser for a provider that
  does not speak plain OpenAI-compatible SSE).
- If a dependency turns out to be unnecessary later, remove it from
  `backend/requirements.txt` and strike its row here in the same commit.
