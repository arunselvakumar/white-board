import { nextJsConfig } from "@repo/eslint-config/next-js";

// Bounded contexts under `src/` (root ADR-0009, ADR CM-0001). A context
// refers to another context by ID only, so it never imports another
// context's folder; every context may use `src/shared-kernel`. Layer folders
// are flat, so `../../` from a context file leaves the context.
const BOUNDED_CONTEXTS = [
  "organization",
  "masters",
  "projects",
  "site-work",
  "tracking",
  "procurement",
  "finance",
  "labour",
  "sales",
  "hrms",
  "reporting",
  "messaging",
  "marketing",
  "analytics",
];

// The auth vendor stays behind @repo/auth (root ADR-0034).
const AUTH_VENDOR_PATTERNS = [
  {
    regex: "^better-auth(?:/|$)",
    message: "Import auth from @repo/auth/construction/*.",
  },
  {
    regex: "^@repo/auth/(?!construction/)",
    message:
      "Construction Management uses @repo/auth/construction/* (ADR CM-0002).",
  },
];

// Loading states mimic the page they stand in for (root ADR-0047): a bare
// Skeleton bar is drawn only in an area's `*-skeletons.tsx` file, so a new
// generic box has to become a named skeleton there.
const skeletonGuard = {
  files: ["app/**/*.tsx", "components/**/*.tsx"],
  ignores: [
    "**/*-skeleton.tsx",
    "**/*-skeletons.tsx",
    "**/*.stories.tsx",
    "**/*.test.tsx",
  ],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: AUTH_VENDOR_PATTERNS,
        paths: [
          {
            name: "@repo/ui/components/skeleton",
            message:
              "Draw skeleton bars in this area's *-skeletons.tsx, shaped like the loaded page, or use @repo/ui/components/skeleton-kit (ADR-0047).",
          },
        ],
      },
    ],
  },
};

const contextBoundaries = BOUNDED_CONTEXTS.map((context) => ({
  files: [`src/${context}/**/*.{ts,tsx}`],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          ...AUTH_VENDOR_PATTERNS,
          {
            regex: `^@/src/(?!${context}/|shared-kernel/)`,
            message: `The ${context} context may import only its own folder and the shared kernel. Refer to other contexts by ID.`,
          },
          {
            regex: "^\\.\\./\\.\\./",
            message: `The ${context} context may import only its own folder and the shared kernel. Refer to other contexts by ID.`,
          },
        ],
      },
    ],
  },
}));

const sharedKernelBoundary = {
  files: ["src/shared-kernel/**/*.{ts,tsx}"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          ...AUTH_VENDOR_PATTERNS,
          {
            regex: "^@/src/(?!shared-kernel/)",
            message: "The shared kernel imports no bounded context.",
          },
          {
            regex: "^\\.\\./\\.\\./",
            message: "The shared kernel imports no bounded context.",
          },
        ],
      },
    ],
  },
};

// Under `next dev --webpack` a Prisma error can come from another copy of
// the generated client, so `instanceof` is false and a conflict became a 500
// (#98). Match Prisma errors by name and code with the shared helper.
const prismaInstanceofSelector = {
  selector:
    "BinaryExpression[operator='instanceof'][right.object.name='Prisma'][right.property.name=/^PrismaClient.*Error$/]",
  message:
    "Use isPrismaError / isUniqueViolation from @/src/shared-kernel/prisma-errors; instanceof fails across copies of the Prisma client (#98).",
};

const prismaErrorGuard = {
  rules: { "no-restricted-syntax": ["error", prismaInstanceofSelector] },
};

// A page address with a dynamic segment is built with pageHref (ADR
// CM-0045). Typed routes accept `/app/projects/${id}/resources` even after
// the page moved, because a dynamic segment matches any text; pageHref names
// the page by its folder, so a moved page fails check-types. This catches a
// template whose path, before any `?` or `#`, holds an expression. Tests
// and stories build addresses to assert on, so they may. The rule has to
// repeat the Prisma selector: a later config replaces the rule's options.
const pageHrefGuard = {
  files: ["{app,components,lib,src}/**/*.{ts,tsx}"],
  ignores: ["**/*.test.{ts,tsx}", "**/*.stories.tsx", "app/api/**"],
  rules: {
    "no-restricted-syntax": [
      "error",
      prismaInstanceofSelector,
      {
        selector:
          "TemplateLiteral[expressions.length>0][quasis.0.value.cooked=/^[/](app|join)([/][^?#]*)?$/]",
        message:
          'Build a page address with pageHref("/app/…/[id]/…", { id }) from @/lib/page-href (ADR CM-0045), so a moved page fails check-types.',
      },
    ],
  },
};

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nextJsConfig,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["*.js", "*.mjs", "*.cjs"],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      "no-restricted-imports": ["error", { patterns: AUTH_VENDOR_PATTERNS }],
    },
  },
  {
    // Logs go through @repo/logging, which keeps personal data out (ADR-0057).
    files: ["{app,src,lib,components}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "console",
          message: "Use logError, logWarning or reportClientError (ADR-0057).",
        },
      ],
    },
  },
  ...contextBoundaries,
  sharedKernelBoundary,
  skeletonGuard,
  prismaErrorGuard,
  pageHrefGuard,
  {
    // Playwright fixtures hand their value to `use`, which is not React's.
    // Page objects expose every URL as a getter, literal or not, so a
    // subclass can always override the base class's abstract `url`.
    files: ["e2e/**/*.ts"],
    rules: {
      "react-hooks/rules-of-hooks": "off",
      "@typescript-eslint/class-literal-property-style": "off",
    },
  },
  {
    // public/ holds static files served as-is (sw.js is plain browser JS).
    ignores: [
      ".next-verify/**",
      ".next-e2e/**",
      "playwright-report/**",
      "test-results/**",
      "public/**",
    ],
  },
];
