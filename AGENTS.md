# WebShooter Development Guidelines

## General Principles

- Preserve existing backend behaviour unless explicitly instructed otherwise.
- Prefer modifying existing code over large rewrites.
- Explain all significant changes before implementation.
- Maintain TypeScript strict typing.
- Avoid introducing unnecessary dependencies but make productive installs that provide requested functionality.

---

## Documentation Requirements

### Change Overview

For every modified file, add a concise change summary at the top of the file or add to it if one already exists.

Example:

/\*\*

- Change History
- - Added optimistic React Query cache update.
- - Added note hydration protection.
- - Refactored note save mutation.
    \*/

---

### AI Generated Code Documentation

Every non-trivial AI-generated block must contain comments explaining:

- functionality
- reason
- Potential edge cases

Example:

// What: Prevent duplicate note hydration.
// Why: Without this guard, a React Query refresh could overwrite
// active editor content while the user is typing.

---

## Preferred Implementation Strategy

When functionality can be safely obtained from a well-maintained library:

Prefer:

- Preexisting Component installs over custom logic implementation. Like zod for form validation or ReactQuery for server-client data caching
- ShadCN components over custom UI implementation

Do not reinvent functionality already handled by a production-grade library.

---

## Performance Requirements

- Minimise rerenders.
- Avoid unnecessary useEffect usage.
- Debounce network operations where appropriate.
- Prefer memoisation only when there is measurable benefit.
