import type { Metadata } from "next";
import { AuthScreen } from "@/components/auth/AuthScreen";

export const metadata: Metadata = { title: "Create an account · Ushma", description: "Registration preview for the Ushma community platform." };

export default function RegisterPage() {
  return <AuthScreen mode="register" />;
}
