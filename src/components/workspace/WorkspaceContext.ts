"use client";

import { createContext } from "react";
import type { WorkspaceStore } from "@/lib/services/workspace";

export const WorkspaceContext = createContext<WorkspaceStore | null>(null);
