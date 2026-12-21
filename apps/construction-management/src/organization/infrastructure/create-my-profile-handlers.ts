import { isConstructionSmsEnabled } from "@repo/auth/construction/server";
import { prisma, type PrismaClient } from "@repo/construction-db";

// The composition root is wiring, not another context: it hands My Profile
// the labour context's Employee writes (ADR CM-0061 §2).
// eslint-disable-next-line no-restricted-imports
import { profileEmployees } from "@/src/composition/member-employees";
import type { ObjectStorage } from "@/src/shared-kernel/files";
import { objectStorage } from "@/src/shared-kernel/files/storage-from-env";

import { CompanyImages } from "../application/company-images";
import { MyProfileHandlers } from "../application/my-profile-handlers";
import { PrismaMemberPhotoStore } from "./prisma-member-photo-store";
import { PrismaTeamMemberRepository } from "./prisma-team-member-repository";
import { privateDataCipher } from "./private-data-cipher";

export function createMyProfileHandlers(deps?: {
  prisma?: PrismaClient;
  storage?: ObjectStorage;
}) {
  const db = deps?.prisma ?? prisma;
  const storage = deps?.storage ?? objectStorage();
  return new MyProfileHandlers(
    new PrismaTeamMemberRepository(db, privateDataCipher),
    new PrismaMemberPhotoStore(db),
    new CompanyImages(storage),
    undefined,
    isConstructionSmsEnabled,
    profileEmployees({ prisma: db, storage }),
  );
}
