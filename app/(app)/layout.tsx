import { AppShell } from "@/components/app-shell/app-shell";
import { ThemeSync } from "@/components/theme/theme-sync";
import { WorkspaceProvider } from "@/components/workspace/workspace-provider";

/**
 * Workspace layout.
 *
 * The provider wraps every in-app route so navigation between surfaces never
 * re-reads IndexedDB or loses in-flight state.
 */
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceProvider>
      <ThemeSync />
      <AppShell>{children}</AppShell>
    </WorkspaceProvider>
  );
}
