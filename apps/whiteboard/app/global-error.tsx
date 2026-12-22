"use client";

import { WarningCircleIcon } from "@phosphor-icons/react/ssr";
import { reportClientError } from "@repo/logging/browser";
import { Button } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";
import { useEffect } from "react";

import "@repo/ui/globals.css";

/**
 * The last boundary: the root layout failed, or a page outside the app
 * shell did. It replaces the whole document, so it renders its own.
 */
export default function GlobalError({ error }: { error: Error }) {
  useEffect(() => {
    reportClientError(error, { kind: "render", source: "global" });
  }, [error]);

  return (
    <html lang="en" className="font-sans antialiased">
      <body className="bg-background text-foreground">
        <title>Something went wrong</title>
        <main className="p-6">
          <EmptyState
            icon={WarningCircleIcon}
            tone="danger"
            orbit={false}
            title="Something went wrong"
            description="Please try again."
            className="border"
            actions={
              <Button
                type="button"
                onClick={() => {
                  window.location.reload();
                }}
              >
                Try again
              </Button>
            }
          />
        </main>
      </body>
    </html>
  );
}
