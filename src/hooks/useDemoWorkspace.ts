"use client";

import { useContext } from "react";
import { DemoWorkspaceContext } from "@/components/demo/DemoWorkspaceProvider";

export function useDemoWorkspace() {
  const context = useContext(DemoWorkspaceContext);
  if (!context) throw new Error("useDemoWorkspace must be used inside DemoWorkspaceProvider.");
  return context;
}
