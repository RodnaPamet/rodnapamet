import { describe, expect, it } from 'vitest';
import { excerpts, findings } from '../../tests/memory.ts';
import { destructiveMigrations } from './destructive-migrations.ts';

const FILE = 'packages/db/prisma/migrations/20270101_x/migration.sql';
const check = (sql: string) => excerpts(destructiveMigrations, { [FILE]: sql });

describe('R17 destructive migrations', () => {
  it.each([
    'DROP TABLE person',
    'ALTER TABLE person DROP COLUMN nickname',
    'ALTER TABLE person RENAME COLUMN a TO b',
    'ALTER TABLE person ALTER COLUMN born TYPE text',
    'ALTER TABLE person ALTER COLUMN born SET NOT NULL',
    'ALTER TABLE person ADD COLUMN born int NOT NULL',
    'TRUNCATE person',
    'CREATE FUNCTION f() RETURNS void LANGUAGE sql AS $$ TRUNCATE person; $$',
    'delete from person',
    'CREATE FUNCTION f() RETURNS TRIGGER AS $$ DELETE FROM found WHERE born < 1900; $$',
  ])('finds %s', (sql) => {
    expect(check(`CREATE TABLE a (id int);\n${sql};`)).toEqual([sql]);
  });

  it.each([
    'CREATE TABLE person (id uuid NOT NULL)',
    'ALTER TABLE person ADD COLUMN born int',
    "ALTER TABLE person ADD COLUMN kind text NOT NULL DEFAULT 'x'",
    'ALTER TABLE person ADD CONSTRAINT c CHECK (born IS NOT NULL)',
    'CREATE POLICY p ON person FOR DELETE TO rodnapamet_app USING (true)',
    'CREATE TRIGGER t BEFORE UPDATE OR TRUNCATE ON person EXECUTE FUNCTION f()',
    'CREATE FUNCTION f() RETURNS TRIGGER AS $$ DELETE FROM found WHERE person_id = OLD.id; $$',
    '/* DROP TABLE person; */ SELECT 1',
  ])('accepts %s', (sql) => {
    expect(check(`${sql};`)).toEqual([]);
  });

  it('accepts a change that names the release, for that statement only', () => {
    const drop = 'ALTER TABLE person DROP COLUMN nickname';
    const note = '-- Unused since 1.4.0: replaced by the table person_name.';
    expect(check(`${note}\n${drop};`)).toEqual([]);
    expect(check(`-- Not needed any more.\n${drop};`)).toEqual([drop]);
    expect(check(`${note}\n${drop};\nDROP TABLE person;`)).toEqual(['DROP TABLE person']);
  });

  it('does not split a statement at a semicolon inside a text or a function', () => {
    const sql = "SELECT 'a;b';\nCREATE FUNCTION f() AS $$ SELECT 1; $$;\n\nDROP TABLE a";
    expect(findings(destructiveMigrations, { [FILE]: sql })).toEqual([
      { file: FILE, line: 4, excerpt: 'DROP TABLE a' },
    ]);
  });
});
