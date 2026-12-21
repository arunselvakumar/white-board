import { appOrigin, trustedOrigins } from "../urls";
import {
  CONSTRUCTION_LOCAL_ORIGIN,
  CONSTRUCTION_PRODUCTION_ORIGIN,
} from "./constants";

function isVercelProduction(): boolean {
  return process.env["VERCEL_ENV"] === "production";
}

/**
 * The origin links (invites, sign-in callbacks) point at. `BETTER_AUTH_URL`
 * wins when set; a preview uses its own branch URL, and production its
 * Vercel address (ADR CM-0064).
 */
export function constructionOrigin(): string {
  const configured = process.env["BETTER_AUTH_URL"];
  if (configured != null && configured.length > 0)
    return new URL(configured).origin;
  const branch = process.env["VERCEL_BRANCH_URL"];
  if (
    process.env["VERCEL_ENV"] === "preview" &&
    branch != null &&
    branch.length > 0
  )
    return `https://${branch}`;
  if (isVercelProduction()) return CONSTRUCTION_PRODUCTION_ORIGIN;
  return appOrigin(CONSTRUCTION_LOCAL_ORIGIN);
}

/**
 * Origins allowed to call the auth API. Production always trusts its Vercel
 * address, whatever `BETTER_AUTH_URL` says (ADR CM-0064).
 */
export function constructionTrustedOrigins(): string[] {
  const origins = [
    constructionOrigin(),
    ...trustedOrigins(CONSTRUCTION_LOCAL_ORIGIN),
  ];
  if (isVercelProduction()) origins.push(CONSTRUCTION_PRODUCTION_ORIGIN);
  return [...new Set(origins)];
}
