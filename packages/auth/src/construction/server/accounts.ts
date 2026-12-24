import { randomUUID } from "node:crypto";

import { Prisma, prisma } from "@repo/construction-db";
import { hashPassword } from "better-auth/crypto";

import { isPlaceholderEmail, placeholderEmailFor } from "../mobile";
import { COMPANY_WORKSPACE_KIND } from "../roles";

/** What screens show for a User who deleted their account (CM-907). */
export const DELETED_USER_NAME = "Deleted user";

/** The address an erased User's row keeps, so `email` stays unique. */
export function erasedEmailFor(userId: string): string {
  return `deleted+${userId}@invalid`;
}

/** One signed-in device: a live Better Auth session (ADR CM-0021 §9). */
export type DeviceSession = {
  id: string;
  userAgent: string | null;
  /** When the device signed in. */
  createdAt: Date;
  /** Last activity: Better Auth refreshes it at most once a day. */
  updatedAt: Date;
  expiresAt: Date;
};

type Db = Prisma.TransactionClient;

/** What `createPasswordAccount` needs: a name and a mobile or an email. */
export type PasswordAccountInput = {
  name: string;
  email: string | null;
  /** E.164. */
  phoneNumber: string | null;
  password: string;
};

/**
 * `emailTaken`: another User signs in with the email, so this one signs in
 * with the mobile alone. `reused`: an unused User got the password.
 */
export type PasswordAccountResult =
  | { created: true; userId: string; emailTaken: boolean; reused: boolean }
  | { created: false; userId: string };

/** A unique email or mobile that another User has. */
function isTaken(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function findUserByContact(
  db: Db,
  input: { email: string | null; phoneNumber: string | null },
): Promise<string | null> {
  const or: Prisma.IdentityUserWhereInput[] = [];
  if (input.email != null)
    or.push({ email: { equals: input.email, mode: "insensitive" } });
  if (input.phoneNumber != null) {
    or.push({ phoneNumber: input.phoneNumber });
    or.push({ email: placeholderEmailFor(input.phoneNumber) });
  }
  if (or.length === 0) return null;
  const found = await db.identityUser.findFirst({
    where: { OR: or },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  return found?.id ?? null;
}

/** Sets the User's password, adding a `credential` account when they have none. */
async function writePassword(
  tx: Db,
  userId: string,
  hash: string,
  now: Date,
): Promise<void> {
  const credential = await tx.identityAccount.findFirst({
    where: { userId, providerId: "credential" },
    select: { id: true },
  });
  if (credential == null)
    await tx.identityAccount.create({
      data: {
        id: randomUUID(),
        userId,
        accountId: userId,
        providerId: "credential",
        password: hash,
        createdAt: now,
        updatedAt: now,
      },
    });
  else
    await tx.identityAccount.update({
      where: { id: credential.id },
      data: { password: hash, updatedAt: now },
    });
}

/**
 * Whether the User's password is still the one an admin set. Better Auth
 * saves a password they choose just before `mustChangePassword` is cleared,
 * and until then only the credential is newer than the User. The credential
 * stays locked: a password chosen from here on is saved after this
 * transaction, so theirs is the one that stays.
 */
async function hasAdminPassword(tx: Db, userId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ chosen: boolean }[]>`
    SELECT a.updated_at > u.updated_at AS chosen
    FROM identity.accounts a
    JOIN identity.users u ON u.id = a.user_id
    WHERE a.user_id = ${userId} AND a.provider_id = 'credential'
    FOR UPDATE OF a`;
  return rows.every((row) => !row.chosen);
}

/**
 * Gives an unused User a new Temporary Password and these details, and ends
 * its sessions (ADR CM-0077). Unused: an admin set its password, nobody
 * replaced it, and it belongs to no Company. False, with nothing changed,
 * when it is not. A mobile or email left out keeps the stored one.
 */
async function reuseUnusedUser(
  userId: string,
  input: PasswordAccountInput,
): Promise<boolean> {
  const hash = await hashPassword(input.password);
  const now = new Date();
  const { phoneNumber } = input;
  const reuse = async (tx: Db): Promise<boolean> => {
    const user = await tx.identityUser.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (user == null || !(await hasAdminPassword(tx, userId))) return false;
    const email =
      input.email ??
      (phoneNumber != null && isPlaceholderEmail(user.email)
        ? placeholderEmailFor(phoneNumber)
        : user.email);
    // The conditions are part of the write, so a User who joins a Company or
    // chooses a password meanwhile is left alone.
    const { count } = await tx.identityUser.updateMany({
      where: {
        id: userId,
        mustChangePassword: true,
        memberships: { none: {} },
      },
      data: {
        name: input.name,
        email,
        ...(email.toLowerCase() === user.email.toLowerCase()
          ? {}
          : { emailVerified: false }),
        ...(phoneNumber == null
          ? {}
          : { phoneNumber, phoneNumberVerified: true }),
        updatedAt: now,
      },
    });
    if (count === 0) return false;
    await writePassword(tx, userId, hash, now);
    await tx.identitySession.deleteMany({ where: { userId } });
    return true;
  };
  try {
    return await prisma.$transaction(reuse);
  } catch (error) {
    // Someone signed up with the same email or mobile meanwhile.
    if (isTaken(error)) return false;
    throw error;
  }
}

/**
 * A new User with this password, to be changed at first sign-in. When
 * someone takes the email or mobile meanwhile, `created` is false.
 */
async function insertPasswordUser(
  input: PasswordAccountInput,
  emailTaken: boolean,
): Promise<PasswordAccountResult> {
  const { email, phoneNumber } = input;
  const userEmail =
    email ?? (phoneNumber == null ? null : placeholderEmailFor(phoneNumber));
  if (userEmail == null)
    throw new Error("A password account needs an email or a mobile.");
  const userId = randomUUID();
  const now = new Date();
  const hash = await hashPassword(input.password);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.identityUser.create({
        data: {
          id: userId,
          name: input.name,
          email: userEmail,
          emailVerified: false,
          phoneNumber,
          phoneNumberVerified: phoneNumber != null,
          mustChangePassword: true,
          createdAt: now,
          updatedAt: now,
        },
      });
      await tx.identityAccount.create({
        data: {
          id: randomUUID(),
          userId,
          accountId: userId,
          providerId: "credential",
          password: hash,
          createdAt: now,
          updatedAt: now,
        },
      });
    });
  } catch (error) {
    // Someone signed up with the same email or mobile meanwhile.
    if (isTaken(error)) {
      const raced = await findUserByContact(prisma, { email, phoneNumber });
      if (raced != null) return { created: false, userId: raced };
    }
    throw error;
  }
  return { created: true, userId, emailTaken, reused: false };
}

/**
 * A User's sessions and the erasure of their identity (CM-907). Sessions
 * live only in `identity.sessions` (no cookie cache, no secondary
 * storage), so deleting the row ends the session on its next request,
 * exactly as Better Auth's `/revoke-session` does. Every function takes an
 * optional transaction so the caller's own changes commit with it.
 */
export const accounts = {
  /** The User's identity profile, for Download My Data (CM-906); null when gone. */
  async profile(userId: string): Promise<{
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    phoneNumber: string | null;
    createdAt: Date;
  } | null> {
    return prisma.identityUser.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        phoneNumber: true,
        createdAt: true,
      },
    });
  },

  /** Share usage data (ADR CM-0081 §7), for a request without their Session. */
  async sharesUsageData(userId: string): Promise<boolean> {
    const user = await prisma.identityUser.findUnique({
      where: { id: userId },
      select: { shareUsageData: true },
    });
    return user?.shareUsageData === true;
  },

  /** Turns Share usage data on or off, in every Company and on every device. */
  async setShareUsageData(userId: string, share: boolean): Promise<void> {
    await prisma.identityUser.update({
      where: { id: userId },
      // Not `updatedAt`: `hasAdminPassword` compares it with the password's.
      data: { shareUsageData: share },
    });
  },

  /** The User's live sessions, most recently active first. */
  async listSessions(
    userId: string,
    now: Date = new Date(),
  ): Promise<DeviceSession[]> {
    return prisma.identitySession.findMany({
      where: { userId, expiresAt: { gt: now } },
      select: {
        id: true,
        userAgent: true,
        createdAt: true,
        updatedAt: true,
        expiresAt: true,
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });
  },

  /**
   * Makes a User who signs in with `password` and must change it first
   * (ADR CM-0030 §6): an admin set it. Hashed like sign-up
   * (`better-auth/crypto`); a mobile-only User gets the placeholder email.
   * The mobile is stored verified, because the admin vouches for it; the
   * email is not (nobody proved it).
   *
   * When a User already has the mobile or email (ADR CM-0077):
   *
   * - an unused one that `mayReuse` allows gets the password;
   * - when only the email is taken, the new User signs in with the mobile
   *   alone (`emailTaken`), and the other User is not touched;
   * - otherwise nothing changes: `created: false` with their id.
   */
  async createPasswordAccount(
    input: PasswordAccountInput,
    mayReuse: (userId: string) => Promise<boolean> = () =>
      Promise.resolve(false),
  ): Promise<PasswordAccountResult> {
    const email = input.email?.trim().toLowerCase() ?? null;
    const phoneNumber = input.phoneNumber;
    if (email == null && phoneNumber == null)
      throw new Error("A password account needs an email or a mobile.");
    const [byMobile, byEmail] = await Promise.all([
      findUserByContact(prisma, { email: null, phoneNumber }),
      findUserByContact(prisma, { email, phoneNumber: null }),
    ]);
    const existing = byMobile ?? byEmail;
    const emailTaken = byEmail != null && byEmail !== existing;
    if (existing != null) {
      if (
        (await mayReuse(existing)) &&
        (await reuseUnusedUser(existing, {
          ...input,
          email: emailTaken ? null : email,
        }))
      )
        return { created: true, userId: existing, emailTaken, reused: true };
      if (byMobile != null || phoneNumber == null)
        return { created: false, userId: existing };
      return insertPasswordUser({ ...input, email: null }, true);
    }
    return insertPasswordUser({ ...input, email }, false);
  },

  /**
   * A password an admin set for a User only their Company relies on (ADR
   * CM-0030 §7): replaces or adds their password, makes them change it at
   * the next sign-in and ends every session.
   */
  async setTemporaryPassword(userId: string, password: string): Promise<void> {
    const hash = await hashPassword(password);
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await writePassword(tx, userId, hash, now);
      await tx.identityUser.update({
        where: { id: userId },
        data: { mustChangePassword: true, updatedAt: now },
      });
      await tx.identitySession.deleteMany({ where: { userId } });
    });
  },

  /**
   * A new sign-in mobile for a User only their Company relies on (ADR
   * CM-0053, CM-0055): an admin corrected the mobile an Employee signs in
   * with. Stored verified, as `createPasswordAccount` does; a placeholder email
   * follows the number. `in_use` when another User has the number already.
   */
  async changeSignInMobile(
    userId: string,
    phoneNumber: string,
  ): Promise<"changed" | "in_use"> {
    const other = await findUserByContact(prisma, {
      email: null,
      phoneNumber,
    });
    if (other != null && other !== userId) return "in_use";
    const user = await prisma.identityUser.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (user == null) throw new Error("The User was not found.");
    try {
      await prisma.identityUser.update({
        where: { id: userId },
        data: {
          phoneNumber,
          phoneNumberVerified: true,
          ...(isPlaceholderEmail(user.email)
            ? { email: placeholderEmailFor(phoneNumber) }
            : {}),
          updatedAt: new Date(),
        },
      });
    } catch (error) {
      // Someone took the number meanwhile.
      if (isTaken(error)) return "in_use";
      throw error;
    }
    return "changed";
  },

  /** The Users among `userIds` who belong to a Company other than this one. */
  async inOtherCompanies(
    workspaceId: string,
    userIds: readonly string[],
  ): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const rows = await prisma.identityWorkspaceMember.findMany({
      where: {
        userId: { in: [...new Set(userIds)] },
        organizationId: { not: workspaceId },
        workspace: { institutionType: COMPANY_WORKSPACE_KIND },
      },
      select: { userId: true },
    });
    return new Set(rows.map((row) => row.userId));
  },

  /** Who signs in with each of these emails, by the email in lower case. */
  async usersByEmail(emails: readonly string[]): Promise<Map<string, string>> {
    if (emails.length === 0) return new Map();
    const rows = await prisma.identityUser.findMany({
      where: {
        email: { in: [...new Set(emails.map((email) => email.toLowerCase()))] },
      },
      select: { id: true, email: true },
    });
    return new Map(rows.map((row) => [row.email, row.id]));
  },

  /** Ends these sessions of the User; returns the ids that were live. */
  async revokeSessions(
    userId: string,
    sessionIds: readonly string[],
    db: Db = prisma,
  ): Promise<string[]> {
    if (sessionIds.length === 0) return [];
    const found = await db.identitySession.findMany({
      where: { userId, id: { in: [...sessionIds] } },
      select: { id: true },
    });
    const ids = found.map((row) => row.id);
    if (ids.length > 0)
      await db.identitySession.deleteMany({
        where: { userId, id: { in: ids } },
      });
    return ids;
  },

  /** Ends every session of the User but `keepSessionId`; returns their ids. */
  async revokeOtherSessions(
    userId: string,
    keepSessionId: string,
    db: Db = prisma,
  ): Promise<string[]> {
    const others = await db.identitySession.findMany({
      where: { userId, id: { not: keepSessionId } },
      select: { id: true },
    });
    return accounts.revokeSessions(
      userId,
      others.map((row) => row.id),
      db,
    );
  },

  /** Ends every session of the User; returns their ids. */
  async revokeAllSessions(userId: string, db: Db = prisma): Promise<string[]> {
    const all = await db.identitySession.findMany({
      where: { userId },
      select: { id: true },
    });
    await db.identitySession.deleteMany({ where: { userId } });
    return all.map((row) => row.id);
  },

  /**
   * Erases a User's identity (CM-907): sessions, sign-in methods and codes
   * go; the row stays so ids elsewhere still point at something, with the
   * name "Deleted user", an address that cannot receive mail, and no
   * mobile or photo. The User can never sign in again, and shares no usage
   * data: a payment of theirs may still be confirmed later.
   */
  async erase(userId: string, db: Db = prisma): Promise<void> {
    const user = await db.identityUser.findUnique({
      where: { id: userId },
      select: { email: true, phoneNumber: true },
    });
    if (user == null) return;
    await db.identitySession.deleteMany({ where: { userId } });
    await db.identityAccount.deleteMany({ where: { userId } });
    // Codes are keyed by the mobile, or by `<type>-otp-<email>`. Match those
    // forms exactly: a bare suffix would also catch `ba@x.com` for `a@x.com`.
    const keys = [
      ...(user.phoneNumber == null ? [] : [{ identifier: user.phoneNumber }]),
      { identifier: user.email },
      { identifier: { endsWith: `-otp-${user.email}` } },
    ];
    await db.identityVerification.deleteMany({ where: { OR: keys } });
    await db.identityWorkspaceInvitation.deleteMany({
      where: { email: user.email, status: "pending" },
    });
    await db.identityUser.update({
      where: { id: userId },
      data: {
        name: DELETED_USER_NAME,
        email: erasedEmailFor(userId),
        emailVerified: false,
        phoneNumber: null,
        phoneNumberVerified: false,
        image: null,
        shareUsageData: false,
        updatedAt: new Date(),
      },
    });
  },
};

/** `accounts.createPasswordAccount`, by name (ADR CM-0030 §6). */
export function createPasswordAccount(
  input: PasswordAccountInput,
  mayReuse?: (userId: string) => Promise<boolean>,
): Promise<PasswordAccountResult> {
  return accounts.createPasswordAccount(input, mayReuse);
}
