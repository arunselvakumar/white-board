import { prisma, type PrismaClient } from "@repo/construction-db";

import { GradeHandlers } from "../application/grade-handlers";
import { PrismaGradeRepository } from "./prisma-grade-repository";

export function createGradeHandlers(deps?: { prisma?: PrismaClient }) {
  return new GradeHandlers(new PrismaGradeRepository(deps?.prisma ?? prisma));
}
