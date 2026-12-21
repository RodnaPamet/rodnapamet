import { defineConfig } from 'prisma/config';

/** Only the command line reads this. The address is the owner's, and only migrations need it. */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env['OWNER_DATABASE_URL'] ?? '' },
});
