import { PGlite } from "@electric-sql/pglite";
import { and, eq, gt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import pg from "pg";
import { boolean, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { randomUUID } from "node:crypto";

const firms = pgTable("firms", { id: text().primaryKey(), name: text().notNull() });
const memberships = pgTable("memberships", {
  userId: text("user_id").notNull(),
  firmId: text("firm_id").notNull().references(() => firms.id),
  active: boolean().notNull(),
}, t => [primaryKey({ columns: [t.userId, t.firmId] })]);
const sessions = pgTable("sessions", {
  token: text().primaryKey(),
  userId: text("user_id").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const demoAccounts = [
  { id: "northline-staff", firmId: "demo-northline", firmName: "Northline Accounting" },
  { id: "cedar-staff", firmId: "demo-cedar", firmName: "Cedar Ledger" },
] as const;

export async function createLocalDb() {
  const client = new PGlite();
  await client.exec(`
    CREATE TABLE firms (id text PRIMARY KEY, name text NOT NULL);
    CREATE TABLE memberships (
      user_id text NOT NULL, firm_id text NOT NULL REFERENCES firms(id),
      active boolean NOT NULL, PRIMARY KEY (user_id, firm_id)
    );
    CREATE TABLE sessions (
      token text PRIMARY KEY, user_id text NOT NULL, expires_at timestamptz NOT NULL
    );
  `);
  const db = drizzle(client);
  await db.transaction(async tx => {
    await tx.insert(firms).values(demoAccounts.map(account => ({ id: account.firmId, name: account.firmName })));
    await tx.insert(memberships).values(demoAccounts.map(account => ({ userId: account.id, firmId: account.firmId, active: true })));
  });
  return { ...sessionStore(db), close: () => client.close() };
}

function sessionStore(db: ReturnType<typeof drizzle> | ReturnType<typeof drizzlePg>, scoped = false) {
  return {
    async signIn(accountId: string) {
      if (!demoAccounts.some(account => account.id === accountId)) return null;
      const token = randomUUID();
      await db.insert(sessions).values({ token, userId: accountId, expiresAt: new Date(Date.now() + 3600000) });
      return token;
    },
    async getFirm(token: string, firmId: string) {
      return db.transaction(async tx => {
        const [session] = await tx.select({ userId: sessions.userId }).from(sessions)
          .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())));
        if (!session) return null;
        if (scoped) await tx.execute(sql`select set_config('eevora.firm_id', ${firmId}, true), set_config('eevora.user_id', ${session.userId}, true)`);
        const [firm] = await tx.select({ id: firms.id, name: firms.name }).from(memberships)
          .innerJoin(firms, eq(firms.id, memberships.firmId))
          .where(and(eq(memberships.userId, session.userId), eq(memberships.active, true), eq(firms.id, firmId)));
        return firm ?? null;
      });
    },
    async signOut(token: string) { await db.delete(sessions).where(eq(sessions.token, token)); },
  };
}

export function createStandaloneStore(pool: pg.Pool) {
  return sessionStore(drizzlePg(pool), true);
}

let localDb: Promise<ReturnType<typeof sessionStore>> | undefined;
export function getLocalDb() {
  if (process.env.NODE_ENV !== "development") throw new Error("Synthetic sign-in is development-only");
  return localDb ??= Promise.resolve(createStandaloneStore(new pg.Pool({
    host: "127.0.0.1", port: 55432, database: "eevora_synthetic", user: "eevora_demo",
  })));
}
