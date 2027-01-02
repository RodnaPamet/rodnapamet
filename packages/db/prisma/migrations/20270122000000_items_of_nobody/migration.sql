-- Whoever leaves us can let the items stay that everybody sees. They then belong to nobody: to one row in "member" that
-- has no address and no telephone. packages/db/src/nobody.ts makes it when the first such item comes. ADR 0071.

ALTER TABLE "departure" ADD COLUMN "items_stay" BOOLEAN NOT NULL DEFAULT false;
GRANT UPDATE ("items_stay") ON "departure" TO rodnapamet_system;

ALTER TABLE "member" DROP CONSTRAINT "member_can_be_reached";
ALTER TABLE "member" ADD CONSTRAINT "member_can_be_reached" CHECK (
  (id = '00000000-0000-0000-0000-000000000000') = (email IS NULL AND phone IS NULL)
);
-- With the row all these items would go.
ALTER POLICY only_who_may_go ON "member" USING (
  id <> '00000000-0000-0000-0000-000000000000'
  AND (
    NOT EXISTS (SELECT FROM "profile" WHERE "profile".member_id = "member".id)
    OR EXISTS (SELECT FROM "departure" WHERE "departure".member_id = "member".id)
  )
);

-- An item never goes from one member to another, and when it goes to nobody it forgets who has brought it.
CREATE FUNCTION keep_contributor() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.member_id <> '00000000-0000-0000-0000-000000000000' OR NEW.state <> 'published' THEN
    RAISE EXCEPTION 'An item stays with its contributor' USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD.calendar_by = OLD.member_id THEN
    NEW.calendar_by = NEW.member_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER archive_item_keeps_contributor BEFORE UPDATE OF "member_id" ON "archive_item" FOR EACH ROW
  WHEN (OLD.member_id <> NEW.member_id) EXECUTE FUNCTION keep_contributor();

-- These follow the item to nobody by themselves.
CREATE FUNCTION forget_declarer() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.declared_by = NEW.member_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER person_mention_forgets_declarer BEFORE UPDATE OF "member_id" ON "person_mention" FOR EACH ROW
  WHEN (OLD.member_id <> NEW.member_id AND OLD.declared_by = OLD.member_id) EXECUTE FUNCTION forget_declarer();

-- Nobody is left who could change it and send it again.
ALTER TABLE "archive_item" ADD CONSTRAINT "archive_item_of_nobody_is_not_changed" CHECK (
  member_id <> '00000000-0000-0000-0000-000000000000' OR state IN ('published', 'hidden', 'removed')
);

-- What our team wrote to the contributor goes, and with it the only explanation that some decisions have.
ALTER TABLE "item_decision" DROP CONSTRAINT "item_decision_is_explained";
ALTER TABLE "item_decision" ADD CONSTRAINT "item_decision_is_explained" CHECK (
  words IS NOT NULL OR NOT reasons @> '{other}' OR member_id = '00000000-0000-0000-0000-000000000000'
);
CREATE FUNCTION forget_words() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.words = NULL;
  RETURN NEW;
END;
$$;
CREATE TRIGGER item_decision_forgets_words BEFORE UPDATE OF "member_id" ON "item_decision" FOR EACH ROW
  WHEN (OLD.member_id <> NEW.member_id) EXECUTE FUNCTION forget_words();

GRANT UPDATE ("member_id") ON "archive_item" TO rodnapamet_system;
