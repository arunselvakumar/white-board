import { prisma, type PrismaClient } from "@repo/construction-db";

// The composition root is wiring, not another context: it hands this
// factory the labour context's Employee reads and writes (ADR CM-0062).
// eslint-disable-next-line no-restricted-imports
import {
  employeeRoleWriter,
  membershipEmployees,
} from "@/src/composition/member-employees";
import { verifyActionCode } from "@/src/shared-kernel/action-codes";

import { AccountActivityHandlers } from "../application/account-activity";
import { AccountDeletionHandlers } from "../application/account-deletion-handlers";
import { CompanyDeletionHandlers } from "../application/company-deletion-handlers";
import {
  DeviceHandlers,
  type PushSessions,
} from "../application/device-handlers";
import { OwnershipHandlers } from "../application/ownership-handlers";
import {
  authAccountCompanies,
  authSessionDirectory,
} from "./auth-account-directories";
import { PrismaAccountActivityStore } from "./prisma-account-activity-store";
import {
  PrismaAccountDeletionStore,
  type AccountErasureHook,
} from "./prisma-account-deletion-store";
import { PrismaCompanyDeletionStore } from "./prisma-company-deletion-store";
import { PrismaCompanyProfileReader } from "./prisma-company-profile-reader";
import { PrismaOwnershipTransferStore } from "./prisma-ownership-transfer-store";
import { PrismaRoleRepository } from "./prisma-role-repository";
import { PrismaTeamMemberRepository } from "./prisma-team-member-repository";
import { privateDataCipher } from "./private-data-cipher";

/** My Profile → Devices (CM-907); push comes from the composition root. */
export function createDeviceHandlers(deps: { push: PushSessions }) {
  return new DeviceHandlers(authSessionDirectory, deps.push);
}

/** Sign-ins and passwords in the audit trail (ADR CM-0082 §4). */
export function createAccountActivityHandlers(deps?: {
  prisma?: PrismaClient;
  clock?: () => Date;
}) {
  return new AccountActivityHandlers(
    new PrismaAccountActivityStore(deps?.prisma ?? prisma),
    deps?.clock,
  );
}

/** Transfer ownership (CM-907). */
export function createOwnershipHandlers(deps?: { prisma?: PrismaClient }) {
  const db = deps?.prisma ?? prisma;
  const members = new PrismaTeamMemberRepository(db, privateDataCipher);
  const roles = new PrismaRoleRepository(db);
  return new OwnershipHandlers(
    members,
    roles,
    new PrismaOwnershipTransferStore(db, members, roles, employeeRoleWriter),
    verifyActionCode,
    membershipEmployees(db),
  );
}

/** Delete My Account (CM-907); messaging's clean-up comes as `hooks`. */
export function createAccountDeletionHandlers(deps: {
  prisma?: PrismaClient;
  hooks: readonly AccountErasureHook[];
}) {
  const db = deps.prisma ?? prisma;
  const members = new PrismaTeamMemberRepository(db, privateDataCipher);
  return new AccountDeletionHandlers(
    authAccountCompanies,
    members,
    new PrismaAccountDeletionStore(db, members, deps.hooks),
    verifyActionCode,
  );
}

/** Delete Company and Cancel deletion (CM-907). */
export function createCompanyDeletionHandlers(deps?: {
  prisma?: PrismaClient;
}) {
  const db = deps?.prisma ?? prisma;
  return new CompanyDeletionHandlers(
    new PrismaCompanyDeletionStore(db),
    new PrismaCompanyProfileReader(db),
    verifyActionCode,
  );
}
