-- A land beyond the border as families call it: Македония, Бесарабия. It stands alone here, because
-- PostgreSQL lets nothing use a new value before the migration that adds it has ended.
ALTER TYPE "area_kind" ADD VALUE 'land';
