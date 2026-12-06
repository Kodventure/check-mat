import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const rooms = sqliteTable('rooms', {
  code: text('code').primaryKey(),
  state: text('state').notNull(),
  revision: integer('revision').notNull().default(0),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('rooms_expires_at_idx').on(table.expiresAt)]);
