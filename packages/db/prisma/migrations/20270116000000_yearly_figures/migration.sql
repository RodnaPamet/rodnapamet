-- How often we hide, answer and remove something in a year, for everybody to read. It is counted when it happens, because
-- what we count is deleted a year later, or together with a profile. ADR 0063.

CREATE TABLE "yearly_figure" (
  "year" SMALLINT NOT NULL,
  -- FIGURES in packages/domain.
  "name" TEXT NOT NULL,
  "count" INTEGER NOT NULL,

  CONSTRAINT "yearly_figure_pkey" PRIMARY KEY ("year", "name"),
  CONSTRAINT "yearly_figure_is_of_our_time" CHECK ("year" BETWEEN 2027 AND 2200),
  CONSTRAINT "yearly_figure_has_a_name" CHECK ("name" ~ '^[a-z_]{1,20}(\.[a-z_]{1,20})?$'),
  CONSTRAINT "yearly_figure_counts_something" CHECK ("count" > 0)
);

ALTER TABLE yearly_figure ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE (count) ON yearly_figure TO rodnapamet_system;
CREATE POLICY system_counts ON yearly_figure FOR ALL TO rodnapamet_system USING (true);
-- Nobody can read in an unfinished year what happened yesterday.
GRANT SELECT ON yearly_figure TO rodnapamet_app;
CREATE POLICY everybody_sees ON yearly_figure FOR SELECT TO rodnapamet_app
  USING (year < extract(year FROM now() AT TIME ZONE 'Europe/Sofia'));
