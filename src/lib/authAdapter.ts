import type { Adapter, AdapterAccount, AdapterUser } from "next-auth/adapters";
import type { Scalars } from "@prisma/orm-postgres/components/runtime";
import db from "@/lib/prisma";
import type { Models } from "@/prisma/contract.d";

type UserRow = Scalars<Models.public_User>;

/** Auth.js types `email` as required; every account here is created from an email address. */
const toUser = (row: UserRow) => row as UserRow & AdapterUser;
const toUserOrNull = (row: UserRow | null) => (row ? toUser(row) : null);

/** The columns Auth.js may set. A key that is left out keeps its value; `undefined` is refused by the ORM. */
function userColumns({ name, email, emailVerified, image }: Partial<AdapterUser>) {
  return {
    ...(name !== undefined && { name }),
    ...(email !== undefined && { email }),
    ...(emailVerified !== undefined && { emailVerified }),
    ...(image !== undefined && { image }),
  };
}

function accountColumns(a: AdapterAccount) {
  return {
    userId: a.userId,
    type: a.type,
    provider: a.provider,
    providerAccountId: a.providerAccountId,
    refresh_token: a.refresh_token ?? null,
    access_token: a.access_token ?? null,
    expires_at: a.expires_at ?? null,
    token_type: a.token_type ?? null,
    scope: a.scope ?? null,
    id_token: a.id_token ?? null,
    session_state: a.session_state == null ? null : String(a.session_state),
  };
}

/**
 * Stores Auth.js users, database sessions and magic-link tokens through Prisma 8.
 * (@auth/prisma-adapter only supports @prisma/client, which ends at Prisma 7.)
 */
export const authAdapter: Adapter = {
  // The id Auth.js suggests is ignored: ids are cuids made by the ORM.
  async createUser(user) {
    return toUser(await db.orm.public.User.create(userColumns(user)));
  },
  async getUser(id) {
    return toUserOrNull(await db.orm.public.User.where({ id }).first());
  },
  async getUserByEmail(email) {
    return toUserOrNull(await db.orm.public.User.where({ email }).first());
  },
  async getUserByAccount({ provider, providerAccountId }) {
    const account = await db.orm.public.Account.where({ provider, providerAccountId })
      .include("user")
      .first();
    return toUserOrNull(account?.user ?? null);
  },
  async updateUser({ id, ...user }) {
    const row = await db.orm.public.User.where({ id }).updateFirst(userColumns(user));
    if (!row) throw new Error("User to update was not found");
    return toUser(row);
  },
  async linkAccount(account) {
    await db.orm.public.Account.create(accountColumns(account));
  },
  async createSession({ sessionToken, userId, expires }) {
    return db.orm.public.Session.create({ sessionToken, userId, expires });
  },
  async getSessionAndUser(sessionToken) {
    const row = await db.orm.public.Session.where({ sessionToken }).include("user").first();
    if (!row) return null;
    const { user, ...session } = row;
    return { session, user: toUser(user) };
  },
  async updateSession({ sessionToken, userId, expires }) {
    return db.orm.public.Session.where({ sessionToken }).updateFirst({
      ...(userId !== undefined && { userId }),
      ...(expires !== undefined && { expires }),
    });
  },
  async deleteSession(sessionToken) {
    await db.orm.public.Session.where({ sessionToken }).deleteFirst();
  },
  async createVerificationToken({ identifier, token, expires }) {
    return db.orm.public.VerificationToken.create({ identifier, token, expires });
  },
  /** Deletes and returns the token in one statement, so a magic link works once. */
  // eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- named by Auth.js
  async useVerificationToken({ identifier, token }) {
    // The table has no primary key, which `deleteFirst` needs. `token` is unique, so this is one row at most.
    const [used] = await db.orm.public.VerificationToken.where({ identifier, token }).deleteAll();
    return used ?? null;
  },
};
