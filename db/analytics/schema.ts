export const analyticsSchema=`CREATE TABLE IF NOT EXISTS ssc_usage_events(id bigserial PRIMARY KEY,session_id uuid NOT NULL,event text NOT NULL,path text NOT NULL,slug text NOT NULL DEFAULT '',bucket timestamptz NOT NULL DEFAULT date_trunc('minute',now()),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(session_id,event,path,slug,bucket));
ALTER TABLE ssc_usage_events ADD COLUMN IF NOT EXISTS observed_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE IF NOT EXISTS ssc_visit_sessions(id uuid PRIMARY KEY,source text NOT NULL,medium text NOT NULL DEFAULT '',campaign text NOT NULL DEFAULT '',ad text NOT NULL DEFAULT '',adset text NOT NULL DEFAULT '',landing text NOT NULL,device text NOT NULL,last_path text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),last_seen timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ssc_visit_time ON ssc_visit_sessions(created_at);
CREATE TABLE IF NOT EXISTS ssc_marketing_checkouts(session_id text PRIMARY KEY,user_id text NOT NULL,visit_id uuid,context jsonb NOT NULL DEFAULT '{}',meta_allowed boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now(),paid_at timestamptz);
CREATE TABLE IF NOT EXISTS ssc_meta_queue(event_id text PRIMARY KEY,event jsonb NOT NULL,status text NOT NULL DEFAULT 'pending',attempts int NOT NULL DEFAULT 0,next_attempt timestamptz NOT NULL DEFAULT now(),lease_until timestamptz,sent_at timestamptz,error text);
CREATE INDEX IF NOT EXISTS ssc_usage_time ON ssc_usage_events(created_at);
CREATE INDEX IF NOT EXISTS ssc_usage_journey_time ON ssc_usage_events(session_id,created_at);
ALTER TABLE ssc_visit_sessions ADD COLUMN IF NOT EXISTS qa_run_id uuid;
ALTER TABLE ssc_usage_events ADD COLUMN IF NOT EXISTS intent text NOT NULL DEFAULT '';
ALTER TABLE ssc_marketing_checkouts ADD COLUMN IF NOT EXISTS checkout_kind text NOT NULL DEFAULT 'unknown',ADD COLUMN IF NOT EXISTS includes_membership boolean NOT NULL DEFAULT false,ADD COLUMN IF NOT EXISTS first_membership boolean NOT NULL DEFAULT false,ADD COLUMN IF NOT EXISTS qa_run_id uuid;
ALTER TABLE ssc_meta_queue ADD COLUMN IF NOT EXISTS qa_run_id uuid,ADD COLUMN IF NOT EXISTS test_event_code text;
CREATE TABLE IF NOT EXISTS ssc_measurement_qa_runs(id uuid PRIMARY KEY,token_hash text NOT NULL UNIQUE,meta_test_code text NOT NULL,created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,started_at timestamptz);
CREATE TABLE IF NOT EXISTS ssc_analytics_revisions(id text PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO ssc_analytics_revisions(id) VALUES('membership-steps-v2') ON CONFLICT DO NOTHING;
WITH revision AS (INSERT INTO ssc_analytics_revisions(id) VALUES('checkout-types-v1') ON CONFLICT DO NOTHING RETURNING id)
UPDATE ssc_marketing_checkouts m SET checkout_kind=coalesce(c.payload->'metadata'->>'kind','unknown'),includes_membership=coalesce(c.payload->'metadata'->>'membership'='founding-annual',false) FROM ssc_checkouts c WHERE c.session_id=m.session_id AND c.user_id=m.user_id AND EXISTS(SELECT 1 FROM revision);
`;
