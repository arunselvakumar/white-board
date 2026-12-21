import { prisma, type PrismaClient } from "@repo/construction-db";

// The composition root is wiring, not another context: it hands this
// factory the other contexts' `CompanyCreated` listeners (seed copies).
// eslint-disable-next-line no-restricted-imports
import { companyCreatedListeners } from "@/src/composition/company-created-listeners";
// eslint-disable-next-line no-restricted-imports
import { ownerEmployeeWriter } from "@/src/composition/member-employees";
import {
  InProcessEventDispatcher,
  type EventDispatcher,
} from "@/src/shared-kernel/events";

import type { CompanyDirectory } from "../application/company-directory";
import { CreateCompanyHandler } from "../application/create-company";
import { AuthCompanyDirectory } from "./auth-company-directory";
import { PrismaNewCompanyStore } from "./prisma-new-company-store";
import { PrismaTeamMemberRepository } from "./prisma-team-member-repository";
import { privateDataCipher } from "./private-data-cipher";
import { seedRoles } from "./role-seeds";

export function createCompanyHandlers(deps?: {
  prisma?: PrismaClient;
  directory?: CompanyDirectory;
  events?: EventDispatcher;
}) {
  const db = deps?.prisma ?? prisma;
  return {
    create: new CreateCompanyHandler(
      deps?.directory ?? new AuthCompanyDirectory(),
      new PrismaNewCompanyStore(
        db,
        new PrismaTeamMemberRepository(db, privateDataCipher),
        ownerEmployeeWriter,
      ),
      seedRoles,
      deps?.events ?? new InProcessEventDispatcher(companyCreatedListeners()),
    ),
  };
}
