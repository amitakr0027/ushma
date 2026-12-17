import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoWorkspaceProvider } from "@/components/demo/DemoWorkspaceProvider";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DemoWorkspaceProvider><AppShell>{children}</AppShell></DemoWorkspaceProvider>;
}
