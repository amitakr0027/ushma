import type { Metadata } from "next";
import { AuthScreen } from "@/components/auth/AuthScreen";

export const metadata: Metadata = { title: "Sign in · Ushma", description: "Sign-in preview for the Ushma community platform." };

export default function LoginPage() {
  return <AuthScreen mode="login" />;
}
