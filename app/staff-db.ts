import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { hostedPreview, previewDatabaseUrl } from "./preview-config.ts";

let database: ReturnType<typeof drizzle> | undefined;

export async function withStaffFirm<T>(
  userId: string,
  firmId: string,
  work: (tx: Parameters<Parameters<ReturnType<typeof drizzle>["transaction"]>[0]>[0]) => Promise<T>,
) {
  const url = process.env.EEVORA_DATABASE_URL;
  if (!url) throw new Error("Missing EEVORA_DATABASE_URL");
  const parsed = new URL(url);
  if (hostedPreview()) previewDatabaseUrl(url, "eevora_demo", true);
  else if (!["localhost", "127.0.0.1"].includes(parsed.hostname) || parsed.pathname !== "/eevora_synthetic" || parsed.username !== "eevora_demo") {
    throw new Error("Staff testing requires the local synthetic database and runtime role");
  }
  const db = database ??= drizzle(new pg.Pool({ connectionString: url, max: 3, connectionTimeoutMillis: 8000 }));
  return db.transaction(async tx => {
    await tx.execute(sql`select set_config('eevora.user_id', ${userId}, true), set_config('eevora.firm_id', ${firmId}, true)`);
    const membership = await tx.execute(sql`select 1 from memberships where user_id=${userId} and firm_id=${firmId} and active`);
    if (!membership.rows.length) return null;
    return work(tx);
  });
}
