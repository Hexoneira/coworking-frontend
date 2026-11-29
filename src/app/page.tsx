import { WorkspaceEntry } from "@/features/workspace/workspace-entry";
import { WorkspaceSessionProvider } from "@/features/workspace/workspace-session-provider";

export default function HomePage() {
  return (
    <WorkspaceSessionProvider>
      <WorkspaceEntry />
    </WorkspaceSessionProvider>
  );
}
