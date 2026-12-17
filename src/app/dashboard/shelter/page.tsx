import type { Metadata } from "next";
import { ShelterDashboard } from "@/components/shelter/ShelterDashboard";

export const metadata: Metadata = { title: "Shelter workspace · Ushma", description: "Preview shelter requests and delivery confirmation." };

export default function ShelterPage() {
  return <ShelterDashboard />;
}
