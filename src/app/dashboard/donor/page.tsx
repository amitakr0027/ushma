import type { Metadata } from "next";
import { DonorDashboard } from "@/components/donor/DonorDashboard";

export const metadata: Metadata = { title: "Donor workspace · Ushma", description: "Preview donation and inventory workflows." };

export default function DonorPage() {
  return <DonorDashboard />;
}
