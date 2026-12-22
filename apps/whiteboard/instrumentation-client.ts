import { installBrowserLogging } from "@repo/logging/browser";

// Before hydration, so errors while the app starts are logged too (ADR-0057).
installBrowserLogging();
