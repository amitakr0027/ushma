import type { Metadata } from "next";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { SELF_ASSIGNABLE_ROLES, type SelfAssignableRole } from "@/types";

export const metadata: Metadata = { title: "Create an account · Ushma", description: "Registration preview for the Ushma community platform." };

function validRole(value: string | string[] | undefined): SelfAssignableRole {
  return typeof value === "string" && (SELF_ASSIGNABLE_ROLES as readonly string[]).includes(value)
    ? value as SelfAssignableRole
    : "DONOR";
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ role?: string | string[] }> }) {
  const params = await searchParams;
  const role = validRole(params.role);
  return <AuthScreen key={role} mode="register" initialRole={role} />;
}
