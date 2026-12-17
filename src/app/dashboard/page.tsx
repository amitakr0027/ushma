import type { Metadata } from "next";
import { DashboardHome } from "@/components/dashboard/DashboardHome";

export const metadata: Metadata = { title: "Workspaces · Ushma", description: "Explore Ushma role previews using sample data." };

export default function DashboardPage() {
  return <DashboardHome />;
}
