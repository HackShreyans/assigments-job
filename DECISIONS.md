# Decisions

## Model and access patterns

PostgreSQL was chosen because job advancement is a transactional state-machine update with an append-only audit record. Relational constraints, row locks, and unique keys express those invariants directly and keep concurrency behavior predictable.

`workers` owns worker identity. `jobs` stores the current state and assignment, optimized for the high-frequency board/list read. `job_status_events` is the immutable history, including previous and new status, actor, optional note, and timestamp. The initial assignment is also an event (`from_status = NULL`). Foreign keys prevent orphaned assignments and histories.

The board uses `jobs(status, id)`; worker queues use `jobs(worker_id, status, id)`; both also provide stable keyset pagination. A job timeline uses `job_status_events(job_id, created_at, id)`. UUID ordering is not chronological, but is stable and adequate for this board; a production system needing newest-first pagination would use a `(created_at, id)` cursor.

## Lifecycle and retry safety

The domain transition function is the single rule: `ASSIGNED → EN_ROUTE → ON_SITE → COMPLETED`, while any non-terminal status may become `CANCELED`. The API applies it server-side inside a transaction after `SELECT ... FOR UPDATE`, serializing concurrent updates to one job. The current-state update and event append commit atomically.

Each advance carries a client-generated idempotency key. A unique `(job_id, idempotency_key)` constraint is the final concurrency guard. A retry with the same target returns the job and creates no event; reuse for a different target is rejected. Input is parsed from the shared Zod contracts at the HTTP boundary. Those schemas are imported by both applications, providing runtime checks and inferred TypeScript types from one source.

The NestJS API is split into job and worker feature modules. Decorator-based controllers map and validate HTTP input, injectable services express use cases, and a global database module provides the persistence model behind an injection token. `AppModule.register()` is the composition root, so tests can replace PostgreSQL with an in-memory model without changing controllers or services. Transactional lifecycle enforcement remains in the PostgreSQL adapter because the state check, row lock, update, and event insert must share one database transaction.

## Scope and follow-ups

The dashboard polls every five seconds, follows pagination until the complete board is loaded, creates/assigns jobs, and shows timelines. For a very large fleet, the UI would virtualize and paginate each status column independently rather than eagerly follow every page. The Expo companion provides mock worker selection and lifecycle actions. Its persistent outbox keeps failed writes with their original idempotency keys and retries them when connectivity returns.

Authentication, authorization, live push, and reassignment were intentionally omitted as non-goals. Next steps would be Postgres-backed integration tests in addition to the fast route/domain suite, richer local caching for fully offline job browsing, structured request logging, and OpenAPI generated from the contracts.
