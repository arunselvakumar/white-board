import { homePathFor } from "@/app/app/_components/app-shell/home-path";
import type { AppHref } from "@/lib/page-href";

import { viewerMenu } from "./viewer-menu";

/** Where the signed-in Team Member lands (`homePathFor`). */
export async function viewerHomePath(): Promise<AppHref> {
  return homePathFor(await viewerMenu());
}
