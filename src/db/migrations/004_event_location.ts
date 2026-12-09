/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Kysely } from 'kysely';

// Optional place for an event, like "Charlotte, NC". Used to look up the
// weather forecast for the confirmed time.
export async function addEventLocation(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('events')
    .addColumn('location', 'varchar(120)')
    .execute();
}

export async function up(db: Kysely<any>): Promise<void> {
  await addEventLocation(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('events').dropColumn('location').execute();
}
