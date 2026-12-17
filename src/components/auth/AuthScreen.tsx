"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Heart, LockKeyhole } from "lucide-react";
import { DemoBanner, Notice } from "@/components/ui/Ui";

export function AuthScreen({ mode }: { mode: "login" | "register" }) {
  const [notice, setNotice] = useState("");
  const isRegister = mode === "register";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(isRegister
      ? "Registration is unavailable in this preview. Cognito is not configured, and no account was created or data sent."
      : "Sign-in is unavailable in this preview. Cognito is not configured, and these credentials were not sent or stored.");
  }

  return (
    <main className="auth-page">
      <div className="auth-top"><Link href="/" className="brand"><span className="brand-mark"><Heart size={17} /></span><span>ushma</span></Link><Link href="/" className="auth-back"><ArrowLeft size={15} /> Public page</Link></div>
      <div className="auth-layout">
        <section className="auth-welcome"><span className="section-kicker">WARMTH STARTS WITH US</span><h1>{isRegister ? <>Make a little<br />room for <em>kindness.</em></> : <>Good to see<br />you <em>again.</em></>}</h1><p>{isRegister ? "Join the community preview and explore how neighbours can coordinate winter relief." : "Come back to your community workspace and see warmth finding its way."}</p><div className="auth-illustration" aria-hidden="true"><span>✳</span><div><Heart size={27} /><small>TOGETHER, A LITTLE WARMER</small></div></div></section>
        <section className="auth-card" aria-labelledby="auth-title"><div className="auth-card-icon"><LockKeyhole size={19} /></div><div className="section-kicker">{isRegister ? "START YOUR JOURNEY" : "WELCOME BACK"}</div><h2 id="auth-title">{isRegister ? "Create your account" : "Sign in to Ushma"}</h2><p className="auth-card-description">{isRegister ? "A few details to get you started." : "Enter your details to continue."}</p>
          <DemoBanner compact />
          <form onSubmit={handleSubmit} className="auth-form">
            {isRegister && <label>Your name<input name="name" required autoComplete="name" maxLength={80} placeholder="Your full name" /></label>}
            <label>Email address<input name="email" type="email" required autoComplete="email" maxLength={254} placeholder="you@example.com" /></label>
            <label>Password<input name="password" type="password" required autoComplete={isRegister ? "new-password" : "current-password"} minLength={8} maxLength={128} placeholder={isRegister ? "At least 8 characters" : "Your password"} /></label>
            {isRegister && <label>I’m joining as<select name="role" defaultValue="DONOR" required><option value="DONOR">A donor</option><option value="SHELTER">A shelter or NGO</option><option value="VOLUNTEER">A volunteer</option></select></label>}
            {notice && <Notice>{notice}</Notice>}
            <button className="app-button button-primary auth-submit" type="submit">{isRegister ? "Create preview account" : "Continue to sign in"}<span aria-hidden="true">→</span></button>
            <p className="auth-disabled-note">Preview screen only. Cognito sign-in is not connected.</p>
          </form>
          <p className="auth-switch">{isRegister ? "Already part of the community?" : "New to Ushma?"} <Link href={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"}</Link></p>
        </section>
      </div>
      <div className="auth-footer">© 2026 USHMA · WARMTH THAT REACHES EVERYONE</div>
    </main>
  );
}
