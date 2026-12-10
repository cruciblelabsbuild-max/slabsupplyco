export const scannerChatSchema=[
 `CREATE TABLE IF NOT EXISTS ssc_scanner_chat_limits(scope text NOT NULL,window_start timestamptz NOT NULL,requests integer NOT NULL CHECK(requests>0),expires_at timestamptz NOT NULL,PRIMARY KEY(scope,window_start))`,
 `CREATE INDEX IF NOT EXISTS ssc_scanner_chat_limit_expiry ON ssc_scanner_chat_limits(expires_at)`,
 `CREATE OR REPLACE FUNCTION ssc_allow_scanner_chat(p_client text,p_now timestamptz DEFAULT now()) RETURNS boolean LANGUAGE plpgsql AS $$
 DECLARE minute_start timestamptz:=date_trunc('minute',p_now);day_start timestamptz:=date_trunc('day',p_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';keys text[];limits integer[]:=ARRAY[120,2000,10,80];starts timestamptz[];i integer;
 BEGIN
  IF p_client IS NULL OR p_client!~'^[a-f0-9]{64}$' THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('ssc-scanner-chat-rate',0));
  DELETE FROM ssc_scanner_chat_limits WHERE expires_at<=p_now;
  keys:=ARRAY['global-minute','global-day','client-minute:'||p_client,'client-day:'||p_client];starts:=ARRAY[minute_start,day_start,minute_start,day_start];
  FOR i IN 1..4 LOOP
   IF coalesce((SELECT requests FROM ssc_scanner_chat_limits WHERE scope=keys[i] AND window_start=starts[i]),0)>=limits[i] THEN RETURN false; END IF;
  END LOOP;
  FOR i IN 1..4 LOOP
   INSERT INTO ssc_scanner_chat_limits(scope,window_start,requests,expires_at) VALUES(keys[i],starts[i],1,starts[i]+interval '2 days') ON CONFLICT(scope,window_start) DO UPDATE SET requests=ssc_scanner_chat_limits.requests+1;
  END LOOP;
  RETURN true;
 END $$`,
];
