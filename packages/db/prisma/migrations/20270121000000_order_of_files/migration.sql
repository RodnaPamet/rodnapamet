-- Pages that were photographed one by one come in the order of the names that a camera gave them. Whoever brought them
-- can put them in another order, as long as the item is a draft: see ADR 0070. The policy "member_hides" says so.
GRANT UPDATE (position) ON archive_file TO rodnapamet_app;

-- As before. Now this changes too of a file that we have looked at.
CREATE OR REPLACE TRIGGER archive_file_moves_forward BEFORE UPDATE ON archive_file
  FOR EACH ROW WHEN (row_security_active('archive_file') AND CASE OLD.state
    WHEN 'awaited' THEN NEW.state NOT IN ('awaited', 'arrived')
    WHEN 'arrived' THEN NEW.state = 'awaited'
    ELSE to_jsonb(OLD) - '{position,hidden,veiled,muted,silenced,transcript,heard_until,reading}'::text[]
      <> to_jsonb(NEW) - '{position,hidden,veiled,muted,silenced,transcript,heard_until,reading}'::text[]
  END) EXECUTE FUNCTION refuse_file_change();
