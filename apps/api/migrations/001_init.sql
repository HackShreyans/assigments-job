CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title varchar(120) NOT NULL, description text NOT NULL DEFAULT '',
  address varchar(300) NOT NULL, status varchar(20) NOT NULL CHECK (status IN ('ASSIGNED','EN_ROUTE','ON_SITE','COMPLETED','CANCELED')),
  worker_id uuid NOT NULL REFERENCES workers(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jobs_status_id_idx ON jobs(status, id);
CREATE INDEX IF NOT EXISTS jobs_worker_status_id_idx ON jobs(worker_id, status, id);
CREATE TABLE IF NOT EXISTS job_status_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  from_status varchar(20), to_status varchar(20) NOT NULL, actor varchar(120) NOT NULL, note varchar(1000),
  idempotency_key varchar(200), created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(job_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS events_job_created_idx ON job_status_events(job_id, created_at, id);
