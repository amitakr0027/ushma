import type { Metadata } from "next";
import { VolunteerDashboard } from "@/components/volunteer/VolunteerDashboard";

export const metadata: Metadata = { title: "Volunteer workspace · Ushma", description: "Preview volunteer assignment and delivery workflows." };

export default function VolunteerPage() {
  return <VolunteerDashboard />;
}
