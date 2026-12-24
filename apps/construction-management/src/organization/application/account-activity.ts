import type { AuditEvent } from "@/src/shared-kernel/audit";

import { parseUserAgent } from "../domain/user-agent";

/** A User's place in one Company they belong to. */
export type Membership = { workspaceId: string; memberId: string };

/** What a sign-in was attempted with. */
export type SignInName = { email: string } | { mobile: string };

export type AccountActivityStore = {
  /** The Companies the User is a Team Member of now. */
  memberships(userId: string): Promise<Membership[]>;
  findUser(name: SignInName): Promise<string | null>;
  /** Those of `memberships` this session was recorded as signed in to. */
  openedBy(
    memberships: readonly Membership[],
    sessionId: string,
  ): Promise<Membership[]>;
  record(event: AuditEvent): Promise<void>;
  /** Records unless this session was recorded as signed in there already. */
  recordSignIn(event: AuditEvent, sessionId: string): Promise<void>;
  /** Records unless the member has one of this action since `since`. */
  recordUnlessSince(event: AuditEvent, since: Date): Promise<void>;
};

/** One wrong password is worth an entry; the next ones soon after are not. */
const FAILED_SIGN_IN_QUIET_MS = 10 * 60 * 1000;

/** "Chrome on Android"; null when the browser says nothing we know. */
export function deviceLabel(
  userAgent: string | null | undefined,
): string | null {
  const { browser, os } = parseUserAgent(userAgent);
  const known = [browser, os].filter((part) => !part.startsWith("Unknown"));
  return known.length === 0 ? null : known.join(" on ");
}

/**
 * What a User does to their own sign-in, in the audit trail of the Companies
 * it concerns (ADR CM-0082 §4). A sign-in belongs to a Company only once the
 * session opens it, so one Company never learns when a User works in
 * another; a password is the User's own, so all their Companies are told.
 * White Board staff signed in as the User (ADR CM-0029) are left out.
 */
export class AccountActivityHandlers {
  constructor(
    private readonly store: AccountActivityStore,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** The session opened a Company: the first time is its sign-in there. */
  async companyOpened(input: {
    userId: string;
    sessionId: string;
    workspaceId: string;
    userAgent: string | null;
    byStaff: boolean;
  }): Promise<void> {
    if (input.byStaff) return;
    const membership = await this.membership(input.userId, input.workspaceId);
    if (membership == null) return;
    await this.store.recordSignIn(
      this.event("signed_in", input.userId, membership, {
        sessionId: input.sessionId,
        device: deviceLabel(input.userAgent),
      }),
      input.sessionId,
    );
  }

  /** Signing out leaves every Company the session had opened. */
  async signedOut(input: {
    userId: string;
    sessionId: string;
    /** The Active Company, for a session older than this record. */
    workspaceId: string | null;
    byStaff: boolean;
  }): Promise<void> {
    if (input.byStaff) return;
    const mine = await this.store.memberships(input.userId);
    const opened = await this.store.openedBy(mine, input.sessionId);
    for (const membership of mine)
      if (
        membership.workspaceId === input.workspaceId ||
        opened.some((one) => one.workspaceId === membership.workspaceId)
      )
        await this.store.record(
          this.event("signed_out", input.userId, membership, {}),
        );
  }

  /**
   * `replacedBy`: the session that took over from this one when every
   * session ended with the old password. It carries on where the old one
   * was, so it is not another sign-in.
   */
  async passwordChanged(input: {
    userId: string;
    sessionId: string;
    replacedBy: string | null;
  }): Promise<void> {
    const mine = await this.store.memberships(input.userId);
    const opened =
      input.replacedBy == null
        ? []
        : await this.store.openedBy(mine, input.sessionId);
    for (const membership of mine)
      await this.store.record(
        this.event(
          "password_changed",
          input.userId,
          membership,
          opened.some((one) => one.workspaceId === membership.workspaceId)
            ? { sessionId: input.replacedBy }
            : {},
        ),
      );
  }

  /** Forgot password, set with the emailed code. */
  async passwordReset(name: SignInName): Promise<void> {
    const userId = await this.store.findUser(name);
    if (userId == null) return;
    for (const membership of await this.store.memberships(userId))
      await this.store.record(
        this.event("password_reset", userId, membership, {}),
      );
  }

  /** A wrong password for a User who exists; who typed it is not known. */
  async signInFailed(
    name: SignInName,
    userAgent: string | null,
  ): Promise<void> {
    const userId = await this.store.findUser(name);
    if (userId == null) return;
    const since = new Date(this.clock().getTime() - FAILED_SIGN_IN_QUIET_MS);
    for (const membership of await this.store.memberships(userId))
      await this.store.recordUnlessSince(
        this.event("sign_in_failed", userId, membership, {
          device: deviceLabel(userAgent),
        }),
        since,
      );
  }

  /** One other device signed out, or all of them. */
  async devicesSignedOut(input: {
    userId: string;
    workspaceId: string | null;
    which: "one" | "others";
  }): Promise<void> {
    if (input.workspaceId == null) return;
    const membership = await this.membership(input.userId, input.workspaceId);
    if (membership == null) return;
    await this.store.record(
      this.event(
        input.which === "one"
          ? "device_signed_out"
          : "other_devices_signed_out",
        input.userId,
        membership,
        {},
      ),
    );
  }

  private async membership(
    userId: string,
    workspaceId: string,
  ): Promise<Membership | undefined> {
    const mine = await this.store.memberships(userId);
    return mine.find((one) => one.workspaceId === workspaceId);
  }

  private event(
    action: string,
    userId: string,
    membership: Membership,
    details: Record<string, unknown>,
  ): AuditEvent {
    return {
      workspaceId: membership.workspaceId,
      actorUserId: userId,
      action: `team_member.${action}`,
      entityType: "team_member",
      entityId: membership.memberId,
      after: details,
      occurredAt: this.clock(),
    };
  }
}
