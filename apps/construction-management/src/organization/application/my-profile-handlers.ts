import type { AuditEvent } from "@/src/shared-kernel/audit";
import { notFound } from "@/src/shared-kernel/domain-error";
import type { StoredObject } from "@/src/shared-kernel/files";
import { maskIdentifier } from "@/src/shared-kernel/tax-ids";

import { teamMemberDetails, type TeamMember } from "../domain/team-member";
import type { TeamMemberRepository } from "../domain/team-member-repository";
import { photoNotFound, type CompanyImages } from "./company-images";
import type { MemberPhotoStore } from "./member-photo-store";
import {
  toTeamMemberReadModel,
  type TeamMemberReadModel,
} from "./team-member-read-model";

export type MyProfile = TeamMemberReadModel & {
  photoKey: string | null;
  /** False while the mobile is a way to sign in (SMS on, ADR CM-0009). */
  mobileEditable: boolean;
};

/**
 * What a member may change about themself. Mobile is applied only while SMS is off (ADR CM-0009);
 * while it is on the mobile is their sign-in and is ignored. An omitted
 * field stays as it is; null clears it.
 */
export type MyProfileChanges = {
  name: string;
  mobile?: string | null;
  email?: string | null;
  address?: string | null;
  emergencyContact?: string | null;
  aadhaar?: string | null;
  pan?: string | null;
};

/**
 * The person's Employee follows My Profile (ADR CM-0062 §2): the labour
 * context writes it; the composition root hands it over. Each call is its
 * own transaction, made right after My Profile's, and does nothing for a
 * membership without an Employee.
 */
export type ProfileEmployees = {
  followDetails(input: {
    workspaceId: string;
    memberId: string;
    details: {
      name: string;
      mobile: string | null;
      email: string | null;
      address: string | null;
      emergencyContact: string | null;
    };
    by: string;
    now: Date;
  }): Promise<void>;
  /** The same photo, stored again as the Employee's own. */
  setPhoto(input: {
    workspaceId: string;
    memberId: string;
    bytes: Uint8Array;
    contentType: string | null;
    by: string;
  }): Promise<void>;
  removePhoto(input: {
    workspaceId: string;
    memberId: string;
    by: string;
  }): Promise<void>;
};

/** For tests and seeds without Employees. */
export const NO_PROFILE_EMPLOYEES: ProfileEmployees = {
  followDetails: () => Promise.resolve(),
  setPhoto: () => Promise.resolve(),
  removePhoto: () => Promise.resolve(),
};

function masked(value: string | null): string | null {
  return value == null ? null : maskIdentifier(value);
}

/** What the audit keeps: identity numbers masked, never in full. */
function audited(member: TeamMember) {
  const { details } = member;
  return {
    name: details.name,
    mobile: details.mobile,
    email: details.email,
    address: details.address,
    emergencyContact: details.emergencyContact,
    aadhaar: masked(details.aadhaar),
    pan: masked(details.pan),
  };
}

/**
 * My Profile (CM-115): the signed-in User's own Team Member record in the
 * Active Company. Any member may read and change their own; routes pass
 * the Session's User, never an id from the request. Name, mobile, email,
 * address, emergency contact and photo are written to their Employee too,
 * so the two never disagree (ADR CM-0062 §2).
 */
export class MyProfileHandlers {
  constructor(
    private readonly members: TeamMemberRepository,
    private readonly photos: MemberPhotoStore,
    private readonly images: CompanyImages,
    private readonly clock: () => Date = () => new Date(),
    /** Whether a mobile is a way to sign in (SMS on, ADR CM-0009). */
    private readonly mobileSignIn: () => boolean = () => true,
    private readonly employees: ProfileEmployees = NO_PROFILE_EMPLOYEES,
  ) {}

  private async mine(workspaceId: string, userId: string): Promise<TeamMember> {
    const member = await this.members.findByUser(workspaceId, userId);
    if (member == null)
      throw notFound(
        "MY_PROFILE_NOT_FOUND",
        "You have no Team Member record in this Company.",
      );
    return member;
  }

  private async view(member: TeamMember): Promise<MyProfile> {
    const photoKey = await this.photos.photoKey(member.workspaceId, member.id);
    // My Profile shows neither the Role nor the password controls.
    return {
      ...toTeamMemberReadModel(member, {
        roles: new Map(),
        usersInOtherCompanies: new Set(),
        usersByEmail: new Map(),
      }),
      photoKey,
      mobileEditable: !this.mobileSignIn(),
    };
  }

  private audit(member: TeamMember, by: string, action: string): AuditEvent {
    return {
      workspaceId: member.workspaceId,
      actorUserId: by,
      action,
      entityType: "team_member",
      entityId: member.id,
    };
  }

  async get(workspaceId: string, userId: string): Promise<MyProfile> {
    return this.view(await this.mine(workspaceId, userId));
  }

  async update(input: {
    workspaceId: string;
    userId: string;
    changes: MyProfileChanges;
  }): Promise<MyProfile> {
    const member = await this.mine(input.workspaceId, input.userId);
    const before = audited(member);
    const { changes } = input;
    const current = member.details;
    const mobileIsSignIn = this.mobileSignIn();
    const details = teamMemberDetails({
      name: changes.name,
      mobile:
        mobileIsSignIn || changes.mobile === undefined
          ? current.mobile
          : changes.mobile,
      email: changes.email === undefined ? current.email : changes.email,
      address:
        changes.address === undefined ? current.address : changes.address,
      emergencyContact:
        changes.emergencyContact === undefined
          ? current.emergencyContact
          : changes.emergencyContact,
      aadhaar:
        changes.aadhaar === undefined ? current.aadhaar : changes.aadhaar,
      pan: changes.pan === undefined ? current.pan : changes.pan,
    });
    const now = this.clock();
    member.updateDetails(details, input.userId, now, {
      mobileIsSignIn,
    });
    await this.members.save(member, {
      ...this.audit(member, input.userId, "team_member.profile_updated"),
      before,
      after: audited(member),
    });
    // The Employee is the labour context's: its own transaction, right
    // after this one. A failure here leaves the profile saved and is
    // reported; saving My Profile again writes the Employee.
    await this.employees.followDetails({
      workspaceId: member.workspaceId,
      memberId: member.id,
      details: {
        name: member.details.name,
        mobile: member.details.mobile,
        email: member.details.email,
        address: member.details.address,
        emergencyContact: member.details.emergencyContact,
      },
      by: input.userId,
      now,
    });
    return this.view(member);
  }

  /**
   * A member may always see their own Aadhaar and PAN. Logged every time;
   * the route first checks a reveal code (ADR CM-0021 §11).
   */
  async revealIdentifiers(input: {
    workspaceId: string;
    userId: string;
  }): Promise<{ aadhaar: string | null; pan: string | null }> {
    const member = await this.mine(input.workspaceId, input.userId);
    await this.members.save(member, {
      ...this.audit(member, input.userId, "team_member.identifiers_revealed"),
      after: { self: true },
    });
    return { aadhaar: member.details.aadhaar, pan: member.details.pan };
  }

  async setPhoto(input: {
    workspaceId: string;
    userId: string;
    bytes: Uint8Array;
    contentType: string | null;
  }): Promise<MyProfile> {
    const member = await this.mine(input.workspaceId, input.userId);
    const loadedKey = await this.photos.photoKey(member.workspaceId, member.id);
    const now = this.clock();
    const file = await this.images.upload({
      workspaceId: member.workspaceId,
      kind: "member_photo",
      bytes: input.bytes,
      declaredType: input.contentType,
      by: input.userId,
      now,
    });
    await this.images.commit(file, loadedKey, () =>
      this.photos.setPhoto({
        workspaceId: member.workspaceId,
        memberId: member.id,
        key: file.key,
        loadedKey,
        by: input.userId,
        now,
        files: { added: file, removedKey: loadedKey },
        audit: {
          ...this.audit(member, input.userId, "team_member.photo_changed"),
          before: { photoKey: loadedKey },
          after: { photoKey: file.key },
          occurredAt: now,
        },
      }),
    );
    // A copy of its own for the Employee, after the profile's write.
    await this.employees.setPhoto({
      workspaceId: member.workspaceId,
      memberId: member.id,
      bytes: input.bytes,
      contentType: input.contentType,
      by: input.userId,
    });
    return this.view(member);
  }

  /** Removing a photo that is not there is not an error. */
  async removePhoto(input: {
    workspaceId: string;
    userId: string;
  }): Promise<MyProfile> {
    const member = await this.mine(input.workspaceId, input.userId);
    const loadedKey = await this.photos.photoKey(member.workspaceId, member.id);
    if (loadedKey == null) return this.view(member);
    const now = this.clock();
    await this.photos.setPhoto({
      workspaceId: member.workspaceId,
      memberId: member.id,
      key: null,
      loadedKey,
      by: input.userId,
      now,
      files: { removedKey: loadedKey },
      audit: {
        ...this.audit(member, input.userId, "team_member.photo_removed"),
        before: { photoKey: loadedKey },
        after: { photoKey: null },
        occurredAt: now,
      },
    });
    await this.images.discard(loadedKey);
    await this.employees.removePhoto({
      workspaceId: member.workspaceId,
      memberId: member.id,
      by: input.userId,
    });
    return this.view(member);
  }

  async photo(workspaceId: string, userId: string): Promise<StoredObject> {
    const member = await this.mine(workspaceId, userId);
    return this.images.read(
      await this.photos.photoKey(member.workspaceId, member.id),
      photoNotFound,
    );
  }
}
