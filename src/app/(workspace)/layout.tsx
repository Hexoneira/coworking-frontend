import type { ReactNode } from "react";
import { WorkspaceSessionProvider } from "@/features/workspace/workspace-session-provider";

export default function WorkspaceLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <WorkspaceSessionProvider>{children}</WorkspaceSessionProvider>;
}
