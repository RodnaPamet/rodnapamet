-- Finding a page of a book by its words. What they look like is decided in packages/domain (wordsToFind): in small
-- letters and in the spelling of today, with a space before and behind each. Nobody had read anything before this, so
-- no text is without them.
ALTER TABLE "archive_text" ADD COLUMN "words" TEXT NOT NULL DEFAULT '';
ALTER TABLE "text_version" ADD COLUMN "words" TEXT NOT NULL DEFAULT '';

-- The pages of a published item, by their numbers in the whole of it, on which each of the wanted words stands in at
-- least one of its ways: [[" бял", " бел"], [" кон "]].
CREATE FUNCTION pages_with_words(asked uuid, wanted jsonb)
RETURNS TABLE (number integer, file uuid, page integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT shown.first + text.page - 1, text.file_id, text.page::integer
  FROM public.pictures_to_show(asked) AS shown
  JOIN public.archive_text AS text ON text.file_id = shown.file
  LEFT JOIN LATERAL (
    SELECT version.words FROM public.text_version AS version
    WHERE version.file_id = text.file_id AND version.page = text.page
    ORDER BY version.number DESC LIMIT 1
  ) AS latest ON true
  WHERE NOT EXISTS (
    SELECT FROM jsonb_array_elements(wanted) AS word(ways)
    WHERE NOT EXISTS (
      SELECT FROM jsonb_array_elements_text(word.ways) AS way(form)
      WHERE strpos(coalesce(latest.words, text.words), way.form) > 0
    )
  )
$$;
GRANT EXECUTE ON FUNCTION pages_with_words(uuid, jsonb) TO rodnapamet_app;
