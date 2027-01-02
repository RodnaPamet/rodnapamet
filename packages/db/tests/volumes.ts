import type pg from 'pg';

/**
 * How full each table is when the site is as large as it is planned to become: 100,000 accounts, of
 * whom 1,000 are online at once (section 4 of the roadmap). Speed is measured on these tables, so a
 * new table needs an entry here before its tests can pass.
 */
interface Volume {
  readonly rows: number;
  readonly why: string;
  /** Adds the rows. $1 is their number; member(n) and new_id(n) make ids that fit together. */
  readonly sql: string;
}

/** In an order in which every row finds the rows that it points to. */
export const VOLUMES: Readonly<Record<string, Volume>> = {
  member: {
    rows: 100_000,
    why: 'The accounts of the plan.',
    sql: `INSERT INTO member (id, created_at, email, phone, language)
      SELECT pg_temp.member(n), now() - interval '1 year' * n / $1, 'name' || n || '@example.org',
        CASE WHEN n % 3 = 0 THEN '+35988' || lpad(n::text, 7, '0') END,
        CASE WHEN n % 5 = 0 THEN 'en' ELSE 'bg' END::language
      FROM generate_series(1, $1::integer) AS n`,
  },
  password: {
    rows: 100_000,
    why: 'Nearly everybody has one.',
    sql: `INSERT INTO password (member_id, hash, changed_at)
      SELECT id, '$argon2id$v=19$m=47104,t=1,p=1$' || md5(id::text) || '$' || md5(email), created_at
      FROM member LIMIT $1`,
  },
  session: {
    rows: 200_000,
    why: 'A telephone and a computer for each member.',
    sql: `INSERT INTO session (id, member_id, token_hash, kind, device, created_at, last_used_at,
        idle_seconds, expires_at, ends_at)
      SELECT pg_temp.new_id(n), pg_temp.member(1 + n % ($1 / 2)), sha256(n::text::bytea),
        CASE WHEN n % 2 = 0 THEN 'app' ELSE 'web' END::session_kind, 'Firefox, Windows', at, at,
        2592000, at + interval '30 days', at + interval '180 days'
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '29 days' * (1 - n / $1::float) AS at) AS moment`,
  },
  push_device: {
    rows: 50_000,
    why: 'Half of the telephones let the app send messages.',
    sql: `INSERT INTO push_device (session_id, member_id, platform, token, added_at)
      SELECT id, member_id, CASE WHEN n % 4 = 0 THEN 'ios' ELSE 'android' END::push_platform,
        repeat(md5(n::text), 5), created_at
      FROM (SELECT id, member_id, created_at, row_number() OVER () AS n FROM session WHERE kind = 'app' LIMIT $1)
        AS phone`,
  },
  outside_identity: {
    rows: 50_000,
    why: 'Half of the members come with a profile at Google or Apple.',
    sql: `INSERT INTO outside_identity (provider, subject, member_id, created_at)
      SELECT CASE WHEN n % 4 = 0 THEN 'apple' ELSE 'google' END::identity_provider,
        md5(n::text), pg_temp.member(n), now()
      FROM generate_series(1, $1::integer) AS n`,
  },
  data_request: {
    rows: 2000,
    why: 'Two years with almost three requests a day, of which the last month waits for an answer.',
    sql: `INSERT INTO data_request (id, created_at, name, email, language, subject, person_name, wish,
        details, confirmed_at, answer_by, handed_over_at, closed_at, closed_by, outcome, answer)
      SELECT pg_temp.new_id(n), at, 'Name ' || n, 'name' || n || '@example.org', 'bg', 'deceased',
        'Name ' || n, 'copy', repeat('A sentence. ', 30), at, at::date + 30, at,
        CASE WHEN is_old THEN at + interval '20 days' END,
        CASE WHEN is_old THEN gen_random_uuid() END,
        CASE WHEN is_old THEN 'done'::request_outcome END,
        CASE WHEN is_old THEN repeat('A sentence. ', 30) END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '2 years' * (1 - n / $1::float) AS at) AS moment,
        LATERAL (SELECT at < now() - interval '30 days' AS is_old) AS age`,
  },
  address_proof: {
    rows: 12_000,
    why: 'A day in which as many people sign up as are let in: 500 an hour.',
    sql: `INSERT INTO address_proof (id, created_at, purpose, email, password_hash, language, answered_at)
      SELECT pg_temp.new_id(n), at, 'new_account', 'new' || n || '@example.org',
        '$argon2id$v=19$m=47104,t=1,p=1$' || md5(n::text) || '$' || md5(n::text), 'bg', at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 day' * (1 - n / $1::float) AS at) AS moment`,
  },
  phone_code: {
    rows: 2000,
    why: 'A bit more than the codes of a day, of which at most 60 are sent in an hour.',
    sql: `INSERT INTO phone_code (id, created_at, phone, language, sent_at)
      SELECT pg_temp.new_id(n), at, '+35989' || lpad(n::text, 7, '0'), 'bg', at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 day' * (1 - n / $1::float) AS at) AS moment`,
  },
  contact_code: {
    rows: 1000,
    why: 'Only a day of members who change something.',
    sql: `INSERT INTO contact_code (id, created_at, member_id, email, sent_at)
      SELECT pg_temp.new_id(n), at, pg_temp.member(n), 'other' || n || '@example.org', at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 day' * (1 - n / $1::float) AS at) AS moment`,
  },
  former_contact: {
    rows: 4000,
    why: 'Eight days of members who change something.',
    sql: `INSERT INTO former_contact (id, created_at, member_id, email, changed, until, written_at)
      SELECT pg_temp.new_id(n), at, pg_temp.member(n), 'former' || n || '@example.org', 'email',
        at + interval '1 week', at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '8 days' * (1 - n / $1::float) AS at) AS moment`,
  },
  authenticator: {
    rows: 20_000,
    why: 'One member in ten, if it is offered well.',
    sql: `INSERT INTO authenticator (member_id, secret, created_at, confirmed_at, last_step)
      SELECT pg_temp.member(n), decode(repeat(md5(n::text), 3), 'hex'), now(), now(), 1
      FROM generate_series(1, $1::integer) AS n`,
  },
  recovery_code: {
    rows: 200_000,
    why: 'Ten for each app.',
    sql: `INSERT INTO recovery_code (member_id, hash)
      SELECT pg_temp.member(1 + n / 10), '$test$' || md5(n::text)
      FROM generate_series(0, $1::integer - 1) AS n`,
  },
  half_session: {
    rows: 2000,
    why: 'Only a day of members who sign in with an app.',
    sql: `INSERT INTO half_session (id, created_at, member_id)
      SELECT pg_temp.new_id(n), now() - interval '1 day' * (1 - n / $1::float), pg_temp.member(n)
      FROM generate_series(1, $1::integer) AS n`,
  },
  passkey: {
    rows: 25_000,
    why: 'One member in four, if telephones go on asking for it.',
    sql: `INSERT INTO passkey (id, member_id, credential, public_key, asked_at, device, created_at)
      SELECT pg_temp.new_id(n), pg_temp.member(n), md5(n::text), decode(repeat(md5(n::text), 5), 'hex'),
        now(), 'Chrome, Android', now()
      FROM generate_series(1, $1::integer) AS n`,
  },
  account_notice: {
    rows: 1000,
    why: 'Only a week of members who change something about their second step.',
    sql: `INSERT INTO account_notice (id, created_at, member_id, kind, told_at)
      SELECT pg_temp.new_id(n), at, pg_temp.member(n), 'app_added', at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '7 days' * (1 - n / $1::float) AS at) AS moment`,
  },
  account_recovery: {
    rows: 1000,
    why: 'A year in which one member in a hundred loses every way in.',
    sql: `INSERT INTO account_recovery (id, member_id, email, opened_at, opened_by, opened_check,
        approved_at, approved_by, approved_check, finished_at, finished_by)
      SELECT pg_temp.new_id(n), pg_temp.member(n), 'new' || n || '@example.org', at, one, 'seen',
        at + interval '1 day', other, 'knows_account', at + interval '9 days', one
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 year' * (1 - n / $1::float) AS at) AS moment,
        LATERAL (SELECT gen_random_uuid() AS one, gen_random_uuid() AS other) AS team`,
  },
  profile: {
    rows: 100_000,
    why: 'Each member has told us their name. One in twenty is not grown up.',
    sql: `INSERT INTO profile (member_id, name, grown_up_on)
      SELECT pg_temp.member(n), 'Член ' || n,
        CASE WHEN n % 20 = 0 THEN current_date + (n % 1400)::integer + 1 END
      FROM generate_series(1, $1::integer) AS n`,
  },
  departure: {
    rows: 1000,
    why: 'One of a hundred members leaves in the same two weeks. That would be a bad year.',
    sql: `INSERT INTO departure (member_id, due_at)
      SELECT pg_temp.member(n), now() + interval '14 days' * n / $1
      FROM generate_series(1, $1::integer) AS n`,
  },
  old_account: {
    rows: 5000,
    why: 'Far more than the old site had members. One in five has come and filled in a profile.',
    sql: `INSERT INTO old_account (id, member_id, name)
      SELECT gen_random_uuid(), pg_temp.member(n), CASE WHEN n % 5 > 0 THEN 'Член ' || n END
      FROM generate_series(1, $1::integer) AS n`,
  },
  extra_allowance: {
    rows: 1000,
    why: 'Libraries, schools and families with large collections. Hardly anybody needs more.',
    sql: `INSERT INTO extra_allowance (id, member_id, kind, amount, granted_at)
      SELECT pg_temp.new_id(n), pg_temp.member(n), 'gigabytes', 200, now()
      FROM generate_series(1, $1::integer) AS n`,
  },
  area: {
    rows: 1000,
    why: 'Beside the 531 that come with the site: ten regions with municipalities, as many as former times had.',
    sql: `INSERT INTO area (id, kind, name, name_latin, slug, part_of)
      SELECT code || number, CASE WHEN number = '' THEN 'region' ELSE 'municipality' END::area_kind,
        'Измислено', 'Izmisleno', CASE WHEN number = '' THEN 'izmisleno-' || lower(code) END,
        CASE WHEN number <> '' THEN code END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT 'ZZ' || chr(65 + (n - 1) % 10) AS code,
          CASE WHEN n <= 10 THEN '' ELSE lpad(((n - 1) / 10)::text, 2, '0') END AS number) AS part`,
  },
  settlement: {
    rows: 5000,
    why: 'Beside the 10,330 that come with the site: quarters, huts and places that are gone.',
    sql: `INSERT INTO settlement (id, name, name_latin, kind, status, municipality)
      SELECT 100000 + n, 'Измислено', 'Izmisleno', 'huts', 'abandoned',
        (SELECT id FROM area WHERE id = 'ZZA' || lpad((1 + n % 99)::text, 2, '0'))
      FROM generate_series(1, $1::integer) AS n`,
  },
  settlement_name: {
    rows: 10_000,
    why: 'Beside the 26,000 that come with the site: two for each place that is not in the list.',
    sql: `INSERT INTO settlement_name (settlement, language, name, kind, source, sound)
      SELECT (100001 + (n - 1) / 2)::text, 'bg', 'Измислено' || repeat(' старо', n % 2),
        (ARRAY['present', 'former'])[1 + n % 2]::place_name_kind, 'wikidata',
        'izmisleno' || repeat('staro', n % 2)
      FROM generate_series(1, $1::integer) AS n`,
  },
  settlement_search: {
    rows: 10_000,
    why: 'Beside the 26,000 that come with the site: one for each name that is not in the list.',
    sql: `INSERT INTO settlement_search (settlement, sound, before, language, name, bones, nearly,
        obscurity)
      SELECT (100001 + (n - 1) / 2)::text, sound, '', 'bg',
        'Измислено' || repeat(' старо', n % 2), 'asmsln' || repeat('str', n % 2),
        ARRAY(SELECT DISTINCT left(sound, i - 1) || substr(sound, i + 1)
          FROM generate_series(1, length(sound) + 1) AS i), 30
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT 'izmisleno' || repeat('staro', n % 2)) AS made(sound)`,
  },
  settlement_version: {
    rows: 20_000,
    why: 'Ten versions of the pages of some two thousand places, which many people know well.',
    sql: `INSERT INTO settlement_version (settlement, number, content, source, made_at)
      SELECT 100001 + (n - 1) / 10, 1 + (n - 1) % 10,
        jsonb_build_object('ours', NULL, 'point', NULL, 'names', '[]'::jsonb, 'history',
          jsonb_build_object('text', repeat('What was here. ', 60), 'source', 'A book')),
        CASE WHEN n % 10 <> 1 THEN 'A book' END, now() - interval '1 day'
      FROM generate_series(1, $1::integer) AS n`,
  },
  correction: {
    rows: 30_000,
    why: 'Those behind the versions, and half as many that were declined or that still wait.',
    sql: `INSERT INTO correction (id, member_id, settlement, changes, source, sent_at, state,
        decided_at, decided_by, reason)
      SELECT pg_temp.new_id(n), pg_temp.member(n), 100001 + (n - 1) / 15,
        jsonb_build_object('history', jsonb_build_object('before', NULL, 'after',
          jsonb_build_object('text', repeat('What was here. ', 60), 'source', 'A book'))),
        'A book', at, kind::correction_state,
        CASE WHEN kind <> 'waiting' THEN at + interval '2 days' END,
        CASE WHEN kind <> 'waiting' THEN gen_random_uuid() END,
        CASE WHEN kind = 'declined' THEN 'The book says something else.' END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT CASE WHEN n % 100 = 0 THEN 'waiting' WHEN n % 3 = 0 THEN 'declined'
            ELSE 'accepted' END AS kind,
          now() - interval '2 years' * (1 - n / $1::float) AS at) AS part`,
  },
  steward_application: {
    rows: 3000,
    why: 'Those behind the stewards, and as many that were declined or that still wait.',
    sql: `INSERT INTO steward_application (id, member_id, settlement, why, sent_at, state,
        decided_at, decided_by, reason)
      SELECT pg_temp.new_id(n), pg_temp.member(n), 100001 + (n - 1) / 15,
        repeat('My family is from there. ', 8), at, kind::application_state,
        CASE WHEN kind <> 'waiting' THEN at + interval '2 days' END,
        CASE WHEN kind <> 'waiting' THEN gen_random_uuid() END,
        CASE WHEN kind = 'declined' THEN 'This place has two stewards already.' END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT CASE WHEN n % 100 = 0 THEN 'waiting' WHEN n % 2 = 0 THEN 'declined'
            ELSE 'accepted' END AS kind,
          now() - interval '1 year' * (1 - n / $1::float) AS at) AS part`,
  },
  missing_place: {
    rows: 3000,
    why: 'Quarters, huts and vanished villages. Each second one that members sent becomes a place.',
    sql: `INSERT INTO missing_place (id, member_id, name, kind, status, near, latitude, longitude,
        history, source, sent_at, state, decided_at, decided_by, reason, became)
      SELECT pg_temp.new_id(n), pg_temp.member(n), 'Quarter ' || n, 'quarter', 'existing',
        100001 + (n - 1) / 15, 42.5, 25.5, repeat('Shepherds built it. ', 10),
        'My grandmother was born there', at, kind::correction_state,
        CASE WHEN kind <> 'waiting' THEN at + interval '2 days' END,
        CASE WHEN kind <> 'waiting' THEN gen_random_uuid() END,
        CASE WHEN kind = 'declined' THEN 'It is a part of the village.' END,
        CASE WHEN kind = 'accepted' THEN 100001 + (n - 1) / 15 END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT CASE WHEN n % 100 = 0 THEN 'waiting' WHEN n % 2 = 0 THEN 'declined'
            ELSE 'accepted' END AS kind,
          now() - interval '1 year' * (1 - n / $1::float) AS at) AS part`,
  },
  archive_item: {
    rows: 2_000_000,
    why: 'The items of the plan. All but a few are published.',
    sql: `INSERT INTO archive_item (id, member_id, kind, state, title, description, dated, date_edtf,
        earliest, latest, holder, rights, language, shows_living, begun_at, changed_at, sent_at,
        published_at)
      SELECT pg_temp.new_id(n), pg_temp.member(1 + (n - 1) / 20),
        CASE WHEN n % 50 = 0 THEN 'audio' WHEN n % 20 = 0 THEN 'document' ELSE 'photo' END::item_kind,
        CASE WHEN n % 1000 = 0 THEN 'in_review' WHEN n % 100 = 1 THEN 'draft'
          ELSE 'published' END::item_state,
        'The family in front of the house ' || n, repeat('After the harvest. ', 10), year::text, year::text,
        make_date(year, 1, 1), make_date(year, 12, 31), 'contributor', 'own_work',
        CASE WHEN n % 50 = 0 THEN 'bg' END, n % 3 = 0, at, at, at, at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT 1880 + n % 140 AS year,
          now() - interval '3 years' * (1 - n / $1::float) AS at) AS part`,
  },
  item_review: {
    rows: 1_000,
    why: 'What our team is looking at now.',
    sql: `INSERT INTO item_review (item_id, member_id, reviewer, taken_at, until)
      SELECT pg_temp.new_id(n * 1000), pg_temp.member(1 + (n * 1000 - 1) / 20), gen_random_uuid(), now(),
        now() + interval '1 day'
      FROM generate_series(1, $1::integer) AS n`,
  },
  item_decision: {
    rows: 400_000,
    why: 'A fifth of the items was looked at: those with living people, recordings and the first ones of each member.',
    sql: `INSERT INTO item_decision (id, item_id, member_id, decided_at, decided_by, outcome, checks, reasons, words)
      SELECT pg_temp.new_id(n), pg_temp.new_id(n * 5), pg_temp.member(1 + (n * 5 - 1) / 20), now(),
        gen_random_uuid(), kind::item_outcome,
        CASE WHEN kind = 'published' THEN '{words,pictures,living}' ELSE '{}' END::review_check[],
        CASE WHEN kind = 'sent_back' THEN '{facts_unclear}' ELSE '{}' END::return_reason[],
        CASE WHEN kind = 'sent_back' THEN 'Please write who is in the picture.' END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT CASE WHEN n % 10 = 0 THEN 'sent_back' ELSE 'published' END AS kind) AS part`,
  },
  item_takedown: {
    rows: 4_000,
    why: 'One item in 500, most of them decided already.',
    sql: `INSERT INTO item_takedown (id, item_id, member_id, ground, cause, explanation, taken_down_at, taken_down_by,
        ended_at)
      SELECT pg_temp.new_id(n), pg_temp.new_id(n * 500), pg_temp.member(1 + (n * 500 - 1) / 20), 'law', 'report',
        'The photograph comes from a book that is still protected.', now() - interval '2 days', gen_random_uuid(),
        CASE WHEN n % 20 > 0 THEN now() - interval '1 day' END
      FROM generate_series(1, $1::integer) AS n`,
  },
  item_seal: {
    rows: 1_000,
    why: 'We hope for none. A year with one in 2,000 items would be a terrible one.',
    sql: `INSERT INTO item_seal (item_id, member_id, sealed_at, sealed_by, explanation, kept, files, keep_until)
      SELECT gen_random_uuid(), gen_random_uuid(), now(), gen_random_uuid(), 'Something for the police alone.', '{}',
        ARRAY[gen_random_uuid()], now() + n * interval '8 hours' + interval '1 day'
      FROM generate_series(1, $1::integer) AS n`,
  },
  report: {
    rows: 10_000,
    why: 'One item in 200, and about half of those who report leave an address.',
    sql: `INSERT INTO report (id, created_at, item_id, member_id, kind, explanation, name, email, language, hid_at)
      SELECT pg_temp.new_id(n), now() - n * interval '1 hour', pg_temp.new_id(n * 200),
        pg_temp.member(1 + (n * 200 - 1) / 20), part.kind::report_kind, 'The girl on the left is alive.',
        CASE WHEN n % 2 = 0 THEN 'Visitor ' || n END, CASE WHEN n % 2 = 0 THEN 'visitor' || n || '@example.org' END,
        'bg', CASE WHEN part.kind = 'alive' THEN now() - n * interval '1 hour' END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT CASE WHEN n % 3 = 0 THEN 'alive' ELSE 'mistake' END AS kind) AS part`,
  },
  item_views: {
    rows: 1_500_000,
    why: 'Every published item that somebody has looked at.',
    sql: `INSERT INTO item_views (item_id, member_id, views)
      SELECT pg_temp.new_id(n), pg_temp.member(1 + (n - 1) / 20), 1 + n % 500
      FROM generate_series(1, $1::integer) AS n`,
  },
  item_link: {
    rows: 20_000,
    why: 'One item in a hundred is shown to somebody before it is public, and half of them open it.',
    sql: `INSERT INTO item_link (id, item_id, member_id, hash, made_at, ends_at, opened_by, opened_at)
      SELECT pg_temp.new_id(n), pg_temp.new_id(n * 100), pg_temp.member(1 + (n * 100 - 1) / 20),
        sha256(int4send(n)), now() - interval '1 day', now() + interval '13 days',
        CASE WHEN n % 2 = 0 THEN pg_temp.member(n) END, CASE WHEN n % 2 = 0 THEN now() END
      FROM generate_series(1, $1::integer) AS n`,
  },
  archive_item_settlement: {
    rows: 2_000_000,
    why: 'Nearly every item is about one place.',
    sql: `INSERT INTO archive_item_settlement (item_id, member_id, settlement)
      SELECT pg_temp.new_id(n), pg_temp.member(1 + (n - 1) / 20), 100001 + (n - 1) / 400
      FROM generate_series(1, $1::integer) AS n`,
  },
  archive_file: {
    rows: 2_000_000,
    why: 'One for each item: nearly always a photograph, and a sound for the recordings.',
    sql: `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, upload,
        begun_at, touched_at, arrived_at, checked_at, width, height, seconds, wave)
      SELECT pg_temp.new_id(n), pg_temp.new_id(n), pg_temp.member(1 + (n - 1) / 20), 1,
        CASE WHEN is_heard THEN 'audio/mp4' ELSE 'image/jpeg' END, 1000000 + n % 9000000, sha256(int4send(n)), CASE WHEN is_new THEN 'awaited' ELSE 'ready' END::file_state,
        'upload ' || n, at, at, CASE WHEN NOT is_new THEN at END, CASE WHEN NOT is_new THEN at END,
        CASE WHEN NOT is_new AND NOT is_heard THEN 2400 END,
        CASE WHEN NOT is_new AND NOT is_heard THEN 1800 END,
        CASE WHEN is_heard THEN 1800 END, CASE WHEN is_heard THEN decode(repeat('20406080', 100), 'hex') END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT n % 100 = 1 AS is_new, n % 50 = 0 AS is_heard,
          now() - interval '3 years' * (1 - n / $1::float) AS at) AS part`,
  },
  archive_page: {
    rows: 1_000_000,
    why: 'Five thousand books and documents of 200 pages.',
    sql: `INSERT INTO archive_page (file_id, number, width, height)
      SELECT pg_temp.new_id(1 + (n - 1) / 200), 1 + (n - 1) % 200, 1838, 2600
      FROM generate_series(1, $1::integer) AS n`,
  },
  archive_text: {
    rows: 1_000_000,
    why: 'One for each of these pages. They are much shorter than real ones, which would need gigabytes.',
    sql: `INSERT INTO archive_text (file_id, page, body, hides_number)
      SELECT pg_temp.new_id(1 + (n - 1) / 200), 1 + (n - 1) % 200, 'What is on page ' || n, n % 1000 = 0
      FROM generate_series(1, $1::integer) AS n`,
  },
  text_version: {
    rows: 100_000,
    why: 'People have put right each tenth page.',
    sql: `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at)
      SELECT pg_temp.new_id(1 + (n - 1) / 20), 1 + (n - 1) % 20 * 10, 2, 'What is on page ' || n, n % 2 = 0,
        now() - interval '2 years' * (1 - n / $1::float)
      FROM generate_series(1, $1::integer) AS n`,
  },
  text_correction: {
    rows: 100_000,
    why: 'Those behind the versions. Members stay longer than most of them, and some were declined or still wait.',
    sql: `INSERT INTO text_correction (id, member_id, file_id, page, version, changes, is_whole, sent_at, state,
        decided_at, decided_by, reason, became)
      SELECT pg_temp.new_id(n), pg_temp.member(n), pg_temp.new_id(1 + (n - 1) / 20), 1 + (n - 1) % 20 * 10, 1,
        '[{"at": 0, "before": ["What ls on page"], "after": ["What is on page"]}]', n % 2 = 0, at,
        kind::correction_state, CASE WHEN kind <> 'waiting' THEN at + interval '2 days' END,
        CASE WHEN kind <> 'waiting' THEN gen_random_uuid() END,
        CASE WHEN kind = 'declined' THEN 'The picture says something else.' END,
        CASE WHEN kind = 'accepted' THEN 2 END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT CASE WHEN n % 100 = 0 THEN 'waiting' WHEN n % 20 = 1 THEN 'declined'
            ELSE 'accepted' END AS kind,
          now() - interval '2 years' * (1 - n / $1::float) AS at) AS part`,
  },
  person_mention: {
    rows: 2_000_000,
    why: 'Two people in each second item.',
    sql: `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by, born_in,
        x, y)
      SELECT pg_temp.new_id(n), pg_temp.new_id(item), pg_temp.member(1 + (item - 1) / 20),
        'shown', 'Somebody ' || n, CASE WHEN n % 5 = 0 THEN 'living' ELSE 'deceased' END::declared_status,
        pg_temp.member(1 + (item - 1) / 20), 1870 + n % 130, n % 1000, 400
      FROM generate_series(1, $1::integer) AS n, LATERAL (SELECT n + n % 2 AS item) AS part`,
  },
  recognition: {
    rows: 20_000,
    why: 'One picture in a hundred waits for somebody to say whether it is right.',
    sql: `INSERT INTO recognition (id, file_id, member_id, name, born_in, x, y, known_from, sent_at, agreed_at)
      SELECT pg_temp.new_id(n), pg_temp.new_id(n * 100), pg_temp.member(n), 'Somebody ' || n, 1870 + n % 80, n % 1000,
        400, 'relative', now() - interval '40 days' * (1 - n / $1::float), CASE WHEN n % 5 = 0 THEN now() END
      FROM generate_series(1, $1::integer) AS n`,
  },
  speaker: {
    rows: 100_000,
    why: 'One recording in twenty items, and one person who tells.',
    sql: `INSERT INTO speaker (id, item_id, member_id, position, age, relation, home, shown_as)
      SELECT pg_temp.new_id(20 * n), pg_temp.new_id(20 * n), pg_temp.member(1 + (20 * n - 1) / 20), 1,
        60 + n % 35, 'grandparent', 100001 + (20 * n - 1) / 400, 'initials'
      FROM generate_series(1, $1::integer) AS n`,
  },
  recording_chapter: {
    rows: 500_000,
    why: 'Five in each recording.',
    sql: `INSERT INTO recording_chapter (file_id, second, item_id, member_id, title)
      SELECT pg_temp.new_id(20 * recording), 60 * (n % 5), pg_temp.new_id(20 * recording),
        pg_temp.member(1 + (20 * recording - 1) / 20), 'Chapter ' || n
      FROM generate_series(1, $1::integer) AS n, LATERAL (SELECT 1 + (n - 1) / 5 AS recording) AS part`,
  },
  role_grant: {
    rows: 10_000,
    why: 'Mostly contributors who may publish without review, and a steward for each fourth place.',
    sql: `INSERT INTO role_grant (id, member_id, role, settlement, granted_at, granted_by, shown_as)
      SELECT pg_temp.new_id(n), pg_temp.member(n), kind::role,
        CASE WHEN kind = 'steward' THEN 100000 + n END, now() - interval '1 day', gen_random_uuid(),
        CASE WHEN kind = 'steward' AND n % 2 = 0 THEN 'Steward ' || n END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT CASE WHEN n <= 5 THEN 'admin' WHEN n <= 50 THEN 'moderator'
          WHEN n <= 1400 THEN 'steward' ELSE 'trusted' END AS kind) AS role`,
  },
  suspension: {
    rows: 1000,
    why: 'One member in some hundreds, and a year of those that are over.',
    sql: `INSERT INTO suspension (id, member_id, ground, cause, explanation, began_at, began_by, until)
      SELECT pg_temp.new_id(n), pg_temp.member(n), 'rules', 'report', repeat('What happened. ', 20),
        now() - interval '1 day', gen_random_uuid(), now() + interval '30 days'
      FROM generate_series(1, $1::integer) AS n`,
  },
  recovery_notice: {
    rows: 1000,
    why: 'Only a week of letters and text messages about recoveries.',
    sql: `INSERT INTO recovery_notice (id, created_at, recovery_id, kind, email, sent_at)
      SELECT pg_temp.new_id(n), at, pg_temp.new_id(n), 'claimed', 'old' || n || '@example.org', at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '7 days' * (1 - n / $1::float) AS at) AS moment`,
  },
  identity_code: {
    rows: 1000,
    why: 'Only a day of those whose address the provider does not vouch for.',
    sql: `INSERT INTO identity_code (id, created_at, provider, subject, email, language, sent_at)
      SELECT pg_temp.new_id(n), at, 'google', md5(n::text), 'come' || n || '@example.org', 'bg', at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 day' * (1 - n / $1::float) AS at) AS moment`,
  },
  audit_log: {
    rows: 2_000_000,
    why: 'Each member does twenty things in a year that are written down.',
    sql: `INSERT INTO audit_log (id, created_at, member_id, action, subject_type, subject_id)
      SELECT pg_temp.new_id(n), now() - interval '1 year' * (1 - n / $1::float),
        pg_temp.member(n), 'item.added', 'item', pg_temp.new_id(n)
      FROM generate_series(1, $1::integer) AS n`,
  },
  outbox: {
    rows: 200_000,
    why: 'Events stay for a week, and each member causes two of them in that time.',
    sql: `INSERT INTO outbox (id, aggregate_type, aggregate_id, name, member_id, created_at, delivered_at)
      SELECT pg_temp.new_id(n), 'item', pg_temp.new_id(n), 'item.added', pg_temp.member(n), at, at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 week' * (1 - n / $1::float) AS at) AS moment`,
  },
  delivery: {
    rows: 2000,
    why: 'What piles up while a consumer stands still for two hours.',
    sql: `INSERT INTO delivery (consumer, position, aggregate_id)
      SELECT 'letters', position, aggregate_id FROM outbox ORDER BY position DESC LIMIT $1`,
  },
  idempotency_key: {
    rows: 100_000,
    why: 'What members sent on the last day, with the answers.',
    sql: `INSERT INTO idempotency_key (member_id, key, request_hash, status, response, expires_at)
      SELECT pg_temp.member(n), pg_temp.new_id(n), md5(n::text), 201,
        jsonb_build_object('id', pg_temp.new_id(n)), now() + interval '1 day' * n / $1
      FROM generate_series(1, $1::integer) AS n`,
  },
  contact_message: {
    rows: 6000,
    why: 'A month in which the form is used as often as it allows: 200 times a day.',
    sql: `INSERT INTO contact_message (id, created_at, name, email, text, language, handed_over_at,
        acknowledged_at)
      SELECT pg_temp.new_id(n), at, 'Name ' || n, 'name' || n || '@example.org',
        repeat('A sentence. ', 30), 'bg', at, at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '30 days' * (1 - n / $1::float) AS at) AS moment`,
  },
  archive_entry: {
    rows: 1_978_000,
    why: 'One for each published item.',
    sql: `INSERT INTO archive_entry (item_id, published_at, facets, words, asked_at)
      SELECT pg_temp.new_id(n), now() - interval '3 years' * (1 - n / 2000000::float),
        ARRAY[CASE WHEN n % 50 = 0 THEN 'kind:audio' WHEN n % 20 = 0 THEN 'kind:document' ELSE 'kind:photo' END,
          'place:' || 100001 + (n - 1) / 400, 'area:ZZA' || lpad((1 + (1 + (n - 1) / 400) % 99)::text, 2, '0'),
          'area:ZZA', 'decade:' || 1880 + n % 140 / 10 * 10],
        format('''семейств'':1A ''къщ'':2A ''иван%s'':3B ''жътв'':4C ''дум%s'':5C ''реч%s'':6D ''слов%s'':7D',
          n % 1000, n % 5000, n % 100, n % 70000)::tsvector, now() - n * interval '1 second'
      FROM generate_series(1, 2000000) AS n WHERE n % 1000 <> 0 AND n % 100 <> 1 LIMIT $1`,
  },
  yearly_figure: {
    rows: 1_000,
    why: 'Some twenty figures a year, for longer than any of us will look after them.',
    sql: `INSERT INTO yearly_figure (year, name, count)
      SELECT 2027 + n / 20, 'figure.' || chr(97 + n % 20), n FROM generate_series(1, $1::integer) AS n`,
  },
  rate_limit: {
    rows: 10_000,
    why: 'Every caller of the last hour: ten times as many as are online at once.',
    sql: `INSERT INTO rate_limit (bucket, used, resets_at)
      SELECT md5(n::text), 1 + n % 30, now() + interval '1 hour' * n / $1
      FROM generate_series(1, $1::integer) AS n`,
  },
  consent_slip: {
    rows: 20_000,
    why: 'People without an account: those in photographs and recordings, and readers of our news.',
    sql: `INSERT INTO consent_slip (id, created_at, code_hash, language)
      SELECT pg_temp.new_id(n), now() - interval '1 year' * n / $1, sha256(n::text::bytea), 'bg'
      FROM generate_series(1, $1::integer) AS n`,
  },
  consent: {
    rows: 120_000,
    why: 'Each third member once for the news and once to be found, and two for each slip.',
    sql: `INSERT INTO consent (id, member_id, slip_id, purpose, thing_id, text_version, language, way,
        given_at, taken_by)
      SELECT pg_temp.new_id(n), CASE WHEN n % 3 < 2 THEN pg_temp.member(n - n % 3) END,
        CASE WHEN n % 3 = 2 THEN pg_temp.new_id(1 + n / 3 % ($1 / 6)) END,
        CASE n % 3 WHEN 0 THEN 'news' WHEN 1 THEN 'findable' ELSE 'photo' END::consent_purpose,
        CASE WHEN n % 3 = 2 THEN gen_random_uuid() END, 1, 'bg',
        CASE WHEN n % 3 = 2 THEN 'signed' ELSE 'tap' END::consent_way,
        now() - interval '1 year' * n / $1, CASE WHEN n % 3 = 2 THEN gen_random_uuid() END
      FROM generate_series(1, $1::integer) AS n`,
  },
  consent_withdrawal: {
    rows: 6000,
    why: 'One in twenty changes their mind.',
    sql: `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
      SELECT pg_temp.new_id(n * 20), now(), 'code' FROM generate_series(1, $1::integer) AS n`,
  },
  news_reader: {
    rows: 38_000,
    why: 'Whoever has agreed to the news and has not changed their mind.',
    sql: `INSERT INTO news_reader (consent_id)
      SELECT id FROM consent WHERE purpose = 'news'
        AND NOT EXISTS (SELECT FROM consent_withdrawal WHERE consent_id = consent.id)
      LIMIT $1`,
  },
  notification: {
    rows: 400_000,
    why: 'A year of them: each tenth item, and what became of the suggestions. Most have been seen.',
    sql: `INSERT INTO notification (id, created_at, member_id, kind, item_id, settlement, seen_at)
      SELECT pg_temp.new_id(n), at, pg_temp.member(1 + (n - 1) / 20), kind::notification_kind,
        CASE WHEN n % 20 <> 0 THEN pg_temp.new_id(n) END,
        CASE WHEN n % 20 = 0 THEN (100001 + (n - 1) / 400)::text END,
        CASE WHEN n % 5 <> 0 THEN at + interval '1 day' END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 year' * (1 - n / $1::float) AS at,
          CASE WHEN n % 20 = 0 THEN 'correction_accepted' ELSE 'item_published' END AS kind) AS part`,
  },
  notification_round: {
    rows: 100_000,
    why: 'Four notifications come in one letter. A few letters have not gone out yet.',
    sql: `INSERT INTO notification_round (id, made_at, member_id, channel, told_at)
      SELECT pg_temp.new_id(n), at, pg_temp.member(1 + (4 * n - 1) / 20), 'email',
        CASE WHEN n % 1000 <> 0 THEN at END
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 year' * (1 - n / $1::float) AS at) AS moment`,
  },
  notification_delivery: {
    rows: 400_000,
    why: 'Nearly everybody gets letters. One in a hundred still waits.',
    sql: `INSERT INTO notification_delivery (notification_id, channel, member_id, due_at, round_id)
      SELECT pg_temp.new_id(n), 'email', pg_temp.member(1 + (n - 1) / 20), now() + interval '6 hours',
        CASE WHEN n % 100 <> 0 THEN pg_temp.new_id(1 + (n - 1) / 4) END
      FROM generate_series(1, $1::integer) AS n`,
  },
  notification_wish: {
    rows: 20_000,
    why: 'One in ten decides about it.',
    sql: `INSERT INTO notification_wish (member_id, topic, channel, pace)
      SELECT pg_temp.member(1 + (n - 1) / 2),
        CASE WHEN n % 2 = 0 THEN 'items' ELSE 'suggestions' END::notification_topic, 'email',
        CASE WHEN n % 3 = 0 THEN 'never' ELSE 'at_once' END::notification_pace
      FROM generate_series(1, $1::integer) AS n`,
  },
  quiet_hours: {
    rows: 10_000,
    why: 'Mostly of members who live on another continent.',
    sql: `INSERT INTO quiet_hours (member_id, time_zone, from_hour, until_hour)
      SELECT pg_temp.member(n), 'America/Chicago', 21, 8 FROM generate_series(1, $1::integer) AS n`,
  },
};

const IDS = `
  -- 100,000 members, always the same ones.
  CREATE FUNCTION pg_temp.member(n bigint) RETURNS uuid LANGUAGE sql IMMUTABLE
    RETURN md5('member ' || n % 100000)::uuid;
  -- Begins with the time, as the ids of the site do, because that decides where an index grows.
  CREATE FUNCTION pg_temp.new_id(n bigint) RETURNS uuid LANGUAGE sql IMMUTABLE
    RETURN (lpad(to_hex(1766361600000 + n * 1000), 12, '0') || '7' || substr(md5(n::text), 1, 3)
      || '8' || substr(md5(n::text), 4, 15))::uuid;
`;

/** Fills an empty database, or a share of it, for example 0.001 of every table. */
export async function fill(admin: pg.Client, share = 1): Promise<void> {
  await admin.query(IDS);
  // It puts events in order one at a time, which takes minutes. Here they are in order already.
  await admin.query('ALTER TABLE outbox DISABLE TRIGGER place_event');
  // Here the worker has written everything into the search already.
  await admin.query('ALTER TABLE text_version DISABLE TRIGGER text_version_is_found');
  for (const { rows, sql } of Object.values(VOLUMES)) {
    await admin.query(sql, [Math.ceil(rows * share)]);
  }
  await admin.query('ALTER TABLE text_version ENABLE TRIGGER text_version_is_found');
  await admin.query('ALTER TABLE outbox ENABLE TRIGGER place_event');
  // Without this the database plans its first queries as if all tables were empty.
  await admin.query('VACUUM ANALYZE');
}
