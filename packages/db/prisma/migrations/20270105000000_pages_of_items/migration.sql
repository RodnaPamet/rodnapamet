-- Whether the programs of other libraries may show a published item on their own pages. Whoever can be recognised on
-- a photograph agreed to the archive of the village and to nothing else, so nothing with living people is for them.
CREATE FUNCTION is_for_libraries(asked uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT FROM public.archive_item AS item
    WHERE item.id = asked AND item.state = 'published' AND NOT item.shows_living
  )
$$;

-- How large each page of such an item is, so that those programs can lay out all of them before they have seen any.
-- Counted through the whole item, as in pictures_to_show().
CREATE FUNCTION pages_to_show(asked uuid)
RETURNS TABLE (number integer, width integer, height integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT shown.first + coalesce(page.number, 1) - 1, coalesce(page.width, shown.width),
    coalesce(page.height, shown.height)
  FROM public.pictures_to_show(asked) AS shown
  LEFT JOIN public.archive_page AS page ON page.file_id = shown.file
  WHERE public.is_for_libraries(asked)
$$;

GRANT EXECUTE ON FUNCTION is_for_libraries(uuid), pages_to_show(uuid) TO rodnapamet_app;
