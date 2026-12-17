"use client";

import { useContext } from "react";
import { WorkspaceContext } from "@/components/workspace/WorkspaceContext";

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside WorkspaceContext provider.");
  return context;
}
