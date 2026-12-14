import { boolean, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export type Photo = { key: string; type: string; alt: string };

export const entries = pgTable('durfboot_entries', {
  id: uuid().primaryKey().defaultRandom(),
  kind: text({ enum: ['beeldbank', 'logboek'] }).notNull(),
  title: text().notNull(),
  description: text().notNull(),
  category: text().notNull(),
  tags: text().array().notNull(),
  source: text().notNull(),
  notes: text().notNull(),
  visible: boolean().notNull().default(false),
  inGallery: boolean('in_gallery').notNull().default(false),
  photos: jsonb().$type<Photo[]>().notNull().default([]),
  date: timestamp('entry_date', { mode: 'string', withTimezone: true }).notNull(),
  revision: integer().notNull().default(1),
});
