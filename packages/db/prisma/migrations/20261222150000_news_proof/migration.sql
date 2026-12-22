-- Whoever wants our news shows that the address is theirs, as for an account.
ALTER TYPE "proof_purpose" ADD VALUE 'news';

-- Somebody may have asked for our news before they opened an account with the same address. The address is
-- theirs, so they see this consent in their account, beside those that they give there.
GRANT SELECT ON news_reader TO rodnapamet_app;
CREATE POLICY member_sees ON news_reader FOR SELECT TO rodnapamet_app
  USING (email = (SELECT email FROM member WHERE id = viewer_id()));
CREATE POLICY address_sees ON consent FOR SELECT TO rodnapamet_app
  USING (EXISTS (SELECT FROM news_reader WHERE consent_id = id));
