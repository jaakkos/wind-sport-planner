import { randomUUID } from "node:crypto";
import type { BrowserContext, Page } from "@playwright/test";
import { Client } from "pg";

/** Signs in by adding a session to the test database. */

const db = () => new Client({ connectionString: process.env.DATABASE_URL });
const userIds: string[] = [];

export async function createSession(): Promise<string> {
  const userId = `e2e-${randomUUID()}`;
  const token = randomUUID();
  userIds.push(userId);
  const client = db();
  await client.connect();
  await client.query(`INSERT INTO "User" (id, email) VALUES ($1, $2)`, [
    userId,
    `${userId}@example.test`,
  ]);
  await client.query(
    `INSERT INTO "Session" (id, "sessionToken", "userId", expires) VALUES ($1, $2, $3, now() + interval '1 hour')`,
    [randomUUID(), token, userId],
  );
  await client.end();
  return token;
}

/** For `test.afterAll`. */
export async function deleteTestUsers(): Promise<void> {
  const client = db();
  await client.connect();
  await client.query(`DELETE FROM "User" WHERE id = ANY($1)`, [userIds]);
  await client.end();
}

export const signIn = (context: BrowserContext, token: string, baseURL: string) =>
  context.addCookies([{ name: "authjs.session-token", value: token, url: baseURL }]);

export const blockOutside = (page: Page) =>
  page.route(/^https:\/\//, (route) => route.abort());
