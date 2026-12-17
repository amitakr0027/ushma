"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Heart, LockKeyhole } from "lucide-react";
import { DemoBanner, Notice } from "@/components/ui/Ui";
import { SELF_ASSIGNABLE_ROLES, type SelfAssignableRole } from "@/types";

const ROLE_LABELS: Record<SelfAssignableRole, string> = {
  DONOR: "A donor",
  SHELTER: "A shelter or NGO",
  VOLUNTEER: "A volunteer",
};

const DASHBOARD_BY_ROLE: Record<SelfAssignableRole, string> = {
  DONOR: "/dashboard/donor",
  SHELTER: "/dashboard/shelter",
  VOLUNTEER: "/dashboard/volunteer",
};

export function AuthScreen({ mode, initialRole = "DONOR" }: { mode: "login" | "register"; initialRole?: SelfAssignableRole }) {
  const [notice, setNotice] = useState("");
  const [role, setRole] = useState<SelfAssignableRole>(initialRole);
  const router = useRouter();
  const redirectTimerRef = useRef<number | null>(null);
  const isRegister = mode === "register";

  useEffect(() => () => {
    if (redirectTimerRef.current !== null) window.clearTimeout(redirectTimerRef.current);
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isRegister) {
      setNotice(`Preview only: no account was created or data sent. Opening the ${ROLE_LABELS[role].toLowerCase()} sample dashboard.`);
      if (redirectTimerRef.current !== null) window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = window.setTimeout(() => router.push(DASHBOARD_BY_ROLE[role]), 900);
      return;
    }
    setNotice("Sign-in is unavailable in this preview. Cognito is not configured, and these credentials were not sent or stored.");
  }

  return (
    <main className="auth-page">
      <div className="auth-top"><Link href="/" className="brand"><span className="brand-mark"><Heart size={17} /></span><span>ushma</span></Link><Link href="/" className="auth-back"><ArrowLeft size={15} /> Public page</Link></div>
      <div className="auth-layout">
        <section className="auth-welcome"><span className="section-kicker">WARMTH STARTS WITH US</span><h1>{isRegister ? <>Make a little<br />room for <em>kindness.</em></> : <>Good to see<br />you <em>again.</em></>}</h1><p>{isRegister ? "Join the community preview and explore how neighbours can coordinate winter relief." : "Come back to your community workspace and see warmth finding its way."}</p><div className="auth-illustration" aria-hidden="true"><span>âœ³</span><div><Heart size={27} /><small>TOGETHER, A LITTLE WARMER</small></div></div></section>
        <section className="auth-card" aria-labelledby="auth-title"><div className="auth-card-icon"><LockKeyhole size={19} /></div><div className="section-kicker">{isRegister ? "START YOUR JOURNEY" : "WELCOME BACK"}</div><h2 id="auth-title">{isRegister ? "Create your account" : "Sign in to Ushma"}</h2><p className="auth-card-description">{isRegister ? "A few details to get you started." : "Enter your details to continue."}</p>
          <DemoBanner compact />
          <form onSubmit={handleSubmit} className="auth-form">
            {isRegister && <label>Your name<input name="name" required autoComplete="name" maxLength={80} placeholder="Your full name" /></label>}
            <label>Email address<input name="email" type="email" required autoComplete="email" maxLength={254} placeholder="you@example.com" /></label>
            <label>Password<input name="password" type="password" required autoComplete={isRegister ? "new-password" : "current-password"} minLength={8} maxLength={128} placeholder={isRegister ? "At least 8 characters" : "Your password"} /></label>
            {isRegister && <label>Iâ€™m joining as<select name="role" value={role} onChange={(event) => setRole(event.currentTarget.value as SelfAssignableRole)} required>{SELF_ASSIGNABLE_ROLES.map((option) => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}</select></label>}
            {notice && <Notice>{notice}</Notice>}
            <button className="app-button button-primary auth-submit" type="submit">{isRegister ? "Continue to role preview" : "Continue to sign in"}<span aria-hidden="true">â†’</span></button>
            <p className="auth-disabled-note">Preview screen only. Cognito sign-in is not connected.</p>
          </form>
          <p className="auth-switch">{isRegister ? "Already part of the community?" : "New to Ushma?"} <Link href={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"}</Link></p>
        </section>
      </div>
      <div className="auth-footer">Â© 2026 USHMA Â· WARMTH THAT REACHES EVERYONE</div>
    </main>
  );
}
