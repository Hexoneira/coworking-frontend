import type { ReactNode } from "react";
import { WorkspaceShell } from "@/features/workspace/workspace-shell";

export default function WorkspaceAdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
