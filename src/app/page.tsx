"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, HandHeart, Heart, Menu, Plus, Truck, X } from "lucide-react";

type Supply = { name: string; amount: number; place: string; status: string; color: string; icon: string };

function ContributionSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button className="button button-dark submit-button" type="submit" disabled={pending}>
      {pending ? "Adding your listingâ€¦" : "Add to sample board"} <Plus size={17} aria-hidden="true" />
    </button>
  );
}

const startingSupplies: Supply[] = [
  { name: "Wool blankets", amount: 24, place: "Indiranagar Community Hub", status: "Ready to share", color: "sage", icon: "B" },
  { name: "Winter jackets", amount: 12, place: "Koramangala Collection Point", status: "Matched nearby", color: "peach", icon: "J" },
  { name: "Warm sweaters", amount: 18, place: "Jayanagar Neighbourhood", status: "Ready to share", color: "blue", icon: "S" },
];

const impact = [
  { value: "2,480", label: "warm items shared", note: "and counting" },
  { value: "36", label: "community partners", note: "working together" },
  { value: "12", label: "neighbourhoods", note: "a little warmer" },
];

export default function Home() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [supplies, setSupplies] = useState(startingSupplies);
  const [toast, setToast] = useState("");
  const [filter, setFilter] = useState("Everything");
  const [formError, setFormError] = useState("");
  const contributionButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const dialogWasOpenRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!dialog) {
      if (dialogWasOpenRef.current) {
        dialogWasOpenRef.current = false;
        contributionButtonRef.current?.focus();
      }
      return;
    }

    dialogWasOpenRef.current = true;
    const dialogNode = dialogRef.current;
    const focusableSelector = "a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])";
    dialogNode?.querySelector<HTMLElement>("input")?.focus();

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setDialog(false);
        return;
      }

      if (event.key !== "Tab" || !dialogNode) return;
      const focusable = Array.from(dialogNode.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && (document.activeElement === first || !dialogNode.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogNode.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleDialogKeyDown);
    };
  }, [dialog]);

  function addSupply(formData: FormData) {
    const itemName = String(formData.get("item") || "").trim();
    const qty = Number(formData.get("quantity"));
    const location = String(formData.get("location") || "").trim();

    if (!itemName || !location || !Number.isSafeInteger(qty) || qty < 1 || qty > 999) {
      setFormError("Add an item and neighbourhood, and enter a whole number from 1 to 999.");
      return;
    }

    setSupplies((items) => [{ name: itemName, amount: qty, place: location, status: "Ready to share", color: "peach", icon: itemName.slice(0, 1).toUpperCase() }, ...items]);
    setDialog(false);
    showMessage("Thanks for sharing warmth. This listing is only in the local preview.");
  }

  function showMessage(message: string) {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 3200);
  }

  function closeDialog() {
    setDialog(false);
    setFormError("");
  }

  return (
    <main>
      <header className="topbar">
        <a href="#home" className="brand" aria-label="Ushma home"><span className="brand-mark"><Heart size={17} strokeWidth={2.4} /></span><span>ushma</span></a>
        <nav id="site-navigation" className={`nav-links ${mobileOpen ? "nav-open" : ""}`} aria-label="Main navigation">
          <a href="#how" onClick={() => setMobileOpen(false)}>How it works</a>
          <a href="#roles" onClick={() => setMobileOpen(false)}>Give warmth</a>
          <a href="/register?role=SHELTER" onClick={() => setMobileOpen(false)}>Request warmth</a>
          <a href="/register?role=VOLUNTEER" onClick={() => setMobileOpen(false)}>Volunteer</a>
          <a className="mobile-signin" href="#community" onClick={() => setMobileOpen(false)}>Explore sample board <ArrowRight size={15} /></a>
        </nav>
        <a className="nav-cta" href="#community">Explore sample board <ArrowRight size={15} /></a>
        <button className="menu-toggle" aria-label={mobileOpen ? "Close menu" : "Open menu"} aria-controls="site-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? <X /> : <Menu />}</button>
      </header>

      <section className="hero" id="home">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> GOOD THINGS HAPPEN WHEN WE COME TOGETHER</div>
          <h1>A little warmth<br />goes a <em>long way.</em></h1>
          <p className="hero-text">The jacket in your closet. The blanket you can spare. Someone nearby needs exactly that. Letâ€™s help it find its way.</p>
          <div className="hero-actions"><a className="button button-dark" href="#roles">Choose how to help <ArrowRight size={17} /></a><a className="text-link" href="#community">Explore sample board <ArrowDown size={15} /></a></div>
          <div className="social-proof"><div className="avatar-stack"><span>R</span><span>A</span><span>M</span><span>S</span></div><div><strong>Kindness, close to home</strong><small>Neighbours helping neighbours</small></div></div>
        </div>
        <div className="hero-art" role="img" aria-label="Illustration of a warm winter scarf and a note of kindness">
          <div className="art-note"><span className="note-spark">âœ³</span><span>Thereâ€™s enough<br />warmth to share.</span><Heart size={18} /></div>
          <div className="art-sun" />
          <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
          <div className="scarf"><div className="scarf-tail scarf-tail-one" /><div className="scarf-tail scarf-tail-two" /><div className="scarf-loop" /><div className="scarf-fringe fringe-one" /><div className="scarf-fringe fringe-two" /></div>
          <div className="art-stamp"><Heart size={15} fill="currentColor" /><span>Made of<br />goodness</span></div>
          <span className="art-leaf leaf-one">âœ³</span><span className="art-leaf leaf-two">âœ³</span>
          <div className="art-caption"><span className="caption-line" /> A kinder winter, together</div>
        </div>
        <div className="hero-bottom"><span>BUILT FOR THE PEOPLE NEXT DOOR</span><a href="#how" aria-label="Scroll to how Ushma works"><ArrowDown size={16} /></a><span>MADE WITH CARE IN INDIA</span></div>
      </section>

      <section className="intro-section" id="how"><div className="section-kicker">A SIMPLE IDEA, A REAL DIFFERENCE</div><div className="intro-grid"><h2>Good things shouldnâ€™t<br />get <em>lost along the way.</em></h2><p>Every winter, useful clothes sit in cupboards while someone a few streets away needs them. Ushma brings neighbours, local groups and volunteers together so help gets where it matters â€” simply, thoughtfully, nearby.</p></div><div className="steps-grid">
        <article className="step-card"><span className="step-number">01</span><div className="step-icon step-icon-orange"><Heart size={21} /></div><h3>Share what you can</h3><p>List a warm item youâ€™re ready to pass on. Every little bit counts.</p><a href="#give" aria-label="Share what you can">Start with kindness <ArrowUpRight size={15} /></a></article>
        <article className="step-card"><span className="step-number">02</span><div className="step-icon step-icon-green"><ArrowRight size={21} /></div><h3>Find the right hands</h3><p>Local shelters and community groups tell us whatâ€™s needed most.</p><a href="#community" aria-label="See the community">Meet the community <ArrowUpRight size={15} /></a></article>
        <article className="step-card"><span className="step-number">03</span><div className="step-icon step-icon-blue"><Check size={21} /></div><h3>Make someoneâ€™s day</h3><p>Volunteers help your donation make its final, meaningful journey.</p><a href="#community" aria-label="See warmth in action">See warmth in action <ArrowUpRight size={15} /></a></article>
      </div></section>

      <section className="role-section" id="roles" aria-labelledby="role-section-title">
  <div className="section-kicker">FIND YOUR WAY TO HELP</div>
  <h2 id="role-section-title">How would you like to spread warmth?</h2>
  <p className="role-section-intro">Choose a role to open its registration preview and sample workspace. No account is created.</p>
  <div className="role-card-grid">
    <article className="role-card role-card-donor"><div className="step-icon step-icon-orange"><Heart size={21} aria-hidden="true" /></div><h3>Donor</h3><p>Share blankets, jackets and warm clothes.</p><a href="/register?role=DONOR" className="role-card-action">Give warmth <ArrowRight size={16} aria-hidden="true" /></a></article>
    <article className="role-card role-card-shelter"><div className="step-icon step-icon-green"><HandHeart size={21} aria-hidden="true" /></div><h3>Shelter / NGO</h3><p>Request winter supplies for your community.</p><a href="/register?role=SHELTER" className="role-card-action">Request warmth <ArrowRight size={16} aria-hidden="true" /></a></article>
    <article className="role-card role-card-volunteer"><div className="step-icon step-icon-blue"><Truck size={21} aria-hidden="true" /></div><h3>Volunteer</h3><p>Help deliver donations where they are needed.</p><a href="/register?role=VOLUNTEER" className="role-card-action">Deliver warmth <ArrowRight size={16} aria-hidden="true" /></a></article>
  </div>
</section>
      <section className="community-section" id="community"><div className="community-head"><div><div className="section-kicker">A LITTLE LOOK AT THE NEIGHBOURHOOD</div><h2>Warmth is already<br />finding its way <em>around.</em></h2></div><p>A sample community preview. Listings added here stay only in this browser session; they are not shared with donors, shelters or volunteers.</p></div><div className="community-panel"><div className="panel-top"><div><span className="live-dot" /> SAMPLE COMMUNITY BOARD <span className="panel-city">PREVIEW Â· BENGALURU</span></div><button className="filter-button" aria-pressed={filter !== "Everything"} onClick={() => setFilter(filter === "Everything" ? "Ready to share" : "Everything")}>{filter} <ChevronDown size={15} aria-hidden="true" /></button></div><div className="supply-list">{supplies.filter((item) => filter === "Everything" || item.status === filter).map((item, index) => <article className="supply-row" key={`${item.name}-${index}`}><div className={`item-icon ${item.color}`} aria-hidden="true">{item.icon}</div><div className="item-info"><h3>{item.name}</h3><p>{item.place}</p></div><div className="item-quantity"><strong>{item.amount}</strong><span>items</span></div><span className="item-status"><span />{item.status}</span><button className="row-arrow" onClick={() => showMessage(`${item.name} appears in this local sample preview.`)} aria-label={`About ${item.name}`}><ArrowUpRight size={18} aria-hidden="true" /></button></article>)}</div><div className="panel-foot"><span>Illustrative listings Â· no real donations are recorded</span><a href="#give">See how to share <ArrowRight size={15} /></a></div></div></section>

      <section className="impact-section"><div className="impact-left"><span className="section-kicker">SMALL ACTS, SHARED</span><h2>It adds up to<br /><em>something lovely.</em></h2><p>These are illustrative sample figures for the product preview â€” every real-world winter story starts with a community.</p></div><div className="impact-stats">{impact.map((item) => <div className="impact-stat" key={item.label}><strong>{item.value}</strong><span>{item.label}</span><small>{item.note}</small></div>)}</div><div className="impact-decoration">âœ³</div></section>

      <section className="give-section" id="give"><div className="give-decoration" aria-hidden="true"><span>âœ³</span><span>â™¡</span><span>âœ³</span></div><div className="give-content"><span className="section-kicker">YOUR CUPBOARD, SOMEONEâ€™S COMFORT</span><h2>Have a little<br />warmth to <em>spare?</em></h2><p>A blanket, a jacket, a pair of gloves. Start with what you have and weâ€™ll help it find its way to someone nearby.</p><button ref={contributionButtonRef} className="button button-light" onClick={(event) => { contributionButtonRef.current = event.currentTarget; setFormError(""); setDialog(true); }}>List something to share <ArrowRight size={17} aria-hidden="true" /></button><span className="give-note">It takes about a minute. Kindness included.</span></div><div className="give-aside"><div className="quote-mark" aria-hidden="true">â€œ</div><p>We all have something to give. Sometimes itâ€™s as simple as keeping someone warm.</p><div className="quote-attribution"><span className="quote-avatar" aria-hidden="true">U</span><span>Ushma community<br /><small>Warmth, shared</small></span></div></div></section>

      <section className="impact-strip"><span>WARMTH TRAVELS FURTHER</span><Heart size={15} fill="currentColor" /><span>WHEN WE SEND IT TOGETHER</span><Heart size={15} fill="currentColor" /><span>WARMTH TRAVELS FURTHER</span></section>
      <footer className="footer"><a href="#home" className="brand"><span className="brand-mark"><Heart size={17} strokeWidth={2.4} /></span><span>ushma</span></a><p>A warmer winter, made together.</p><div className="footer-links"><a href="#how">How it works</a><a href="#community">Sample board</a><a href="#give">Get involved</a></div><span className="copyright">Â© 2026 USHMA Â· WARMTH THAT REACHES EVERYONE</span></footer>

      {dialog && <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}><section className="dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="dialog-description"><button className="dialog-close" onClick={closeDialog} aria-label="Close contribution form"><X size={20} aria-hidden="true" /></button><div className="step-icon step-icon-orange" aria-hidden="true"><Heart size={21} /></div><span className="section-kicker">PASS A LITTLE WARMTH ON</span><h2 id="dialog-title">List something to share</h2><p id="dialog-description" className="dialog-description">Try the form in this preview. No community group or other visitor can see your listing.</p><form action={addSupply} onChange={() => setFormError("")}><label>What would you like to share?<input name="item" autoComplete="off" placeholder="e.g. Wool blanket" required maxLength={55} /></label><div className="form-row"><label>How many?<input name="quantity" type="number" inputMode="numeric" min="1" max="999" step="1" defaultValue="1" required /></label><label>Your neighbourhood<input name="location" autoComplete="address-level2" placeholder="e.g. Jayanagar" required maxLength={55} /></label></div>{formError && <p className="form-error" role="alert">{formError}</p>}<ContributionSubmitButton /><small className="demo-note">Preview only Â· stored in this pageâ€™s memory until you leave or reload.</small></form></section></div>}
      {toast && <div className="toast" role="status"><span><Check size={16} /></span>{toast}</div>}
    </main>
  );
}
