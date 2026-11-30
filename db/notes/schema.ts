export const notesSchema=`
CREATE TABLE IF NOT EXISTS ssc_site_notes(id uuid PRIMARY KEY,first_name text NOT NULL CHECK(length(first_name) BETWEEN 1 AND 60),email text NOT NULL CHECK(length(email)<=160),message text NOT NULL CHECK(length(message) BETWEEN 8 AND 1600),ip_hash text NOT NULL,consent boolean NOT NULL CHECK(consent),created_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE INDEX IF NOT EXISTS ssc_site_notes_rate ON ssc_site_notes(ip_hash,created_at);
-- statement
CREATE INDEX IF NOT EXISTS ssc_site_notes_email_rate ON ssc_site_notes(email,created_at);
-- statement
CREATE OR REPLACE FUNCTION ssc_submit_site_note(p_id uuid,p_name text,p_email text,p_message text,p_ip text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE prior ssc_site_notes;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-note-id:'||p_id,0));
 SELECT * INTO prior FROM ssc_site_notes WHERE id=p_id;
 IF FOUND THEN
  IF prior.first_name<>p_name OR prior.email<>p_email OR prior.message<>p_message THEN RAISE EXCEPTION 'NOTE_REQUEST_CHANGED'; END IF;
  RETURN prior.id;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-note-ip:'||p_ip,0));
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-note-email:'||p_email,0));
 IF (SELECT count(*) FROM ssc_site_notes WHERE ip_hash=p_ip AND created_at>now()-interval '24 hours')>=5
 OR (SELECT count(*) FROM ssc_site_notes WHERE email=p_email AND created_at>now()-interval '24 hours')>=5 THEN RAISE EXCEPTION 'NOTE_RATE_LIMIT'; END IF;
 INSERT INTO ssc_site_notes(id,first_name,email,message,ip_hash,consent) VALUES(p_id,p_name,p_email,p_message,p_ip,true);
 INSERT INTO ssc_email_outbox(id,type,user_id,source) VALUES
 ('contact-received:'||p_id,'contact_received','contact:'||p_id,jsonb_build_object('noteId',p_id)),
 ('contact-team:'||p_id,'contact_team','contact:'||p_id,jsonb_build_object('noteId',p_id));
 RETURN p_id;
END $$;
`;
