"use client";
import { useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { useApp } from "./providers";
import { apiBase } from "@/lib/api-base";

const BASE = apiBase;
const input = "w-full rounded-lg border border-line/40 bg-bg px-3 py-2.5 text-ink placeholder:text-muted focus:border-accent";
type State = "idle" | "sending" | "sent" | "error";

// Posts to the public lead endpoint. The hidden "website" field is a honeypot: humans never see it, bots fill it.
export function ContactForm({
  services,
  variant = "standard",
  industries = [],
}: {
  services: string[];
  variant?: "standard" | "industry";
  industries?: string[];
}) {
  const { t } = useApp();
  const path = usePathname();
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "sending") return;
    const form = e.currentTarget, fd = new FormData(form);
    const body: Record<string, string> = { sourcePage: path };
    for (const k of ["name", "email", "company", "serviceInterest", "budget", "timeline", "message", "website"]) { const v = String(fd.get(k) ?? "").trim(); if (v) body[k] = v; }
    setState("sending"); setErrors({}); setMessage("");
    try {
      const res = await fetch(`${BASE}/public/leads`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) { setState("sent"); form.reset(); return; }
      if (json?.error?.details) setErrors(Object.fromEntries((json.error.details as { field: string; message: string }[]).map((d) => [d.field, d.message])));
      setMessage(res.status === 429 ? t.errorRate : json?.error?.code === "VALIDATION_ERROR" ? t.fixFields : t.errorGeneric);
      setState("error");
    } catch { setMessage(t.errorGeneric); setState("error"); }
  }

  if (state === "sent") return (
    <div role="status" className="rounded-card border border-line/25 bg-surface p-8">
      <h2 className="font-display text-2xl font-semibold">{t.sentTitle}</h2><p className="mt-2 text-muted">{t.sentText}</p>
      <button className="mt-6 rounded-lg border border-line/40 px-4 py-2 hover:bg-line/10" onClick={() => setState("idle")}>{t.sendAnother}</button>
    </div>
  );
  const field = (name: string, label: string, el: React.ReactNode) => (
    <label className="block"><span className="mb-1 block text-sm font-medium">{label}</span>{el}{errors[name] && <span role="alert" className="mt-1 block text-sm text-red-500">{errors[name]}</span>}</label>
  );
  const industryMode = variant === "industry";
  return (
    <form onSubmit={submit} noValidate className={`space-y-5 rounded-card border border-line/25 bg-surface p-6 md:p-8${industryMode ? " industry-contact-form" : ""}`}>
      <div className="grid gap-5 sm:grid-cols-2">
        {field("name", `${t.name} *`, <input name="name" required maxLength={100} autoComplete="name" className={input} />)}
        {field("email", `${t.email} *`, <input name="email" type="email" required maxLength={200} autoComplete="email" className={input} />)}
        {industryMode
          ? field("serviceInterest", "Your Industry", <select name="serviceInterest" defaultValue="" className={input}><option value="">Select your industry...</option>{industries.map((industry) => <option key={industry} value={industry}>{industry}</option>)}</select>)
          : <>
              {field("company", t.company, <input name="company" maxLength={120} autoComplete="organization" className={input} />)}
              {field("serviceInterest", t.interest, <select name="serviceInterest" defaultValue="" className={input}><option value="">{t.select}</option>{services.map((s) => <option key={s} value={s}>{s}</option>)}</select>)}
              {field("budget", t.budget, <input name="budget" maxLength={60} className={input} />)}
              {field("timeline", t.timeline, <select name="timeline" defaultValue="" className={input}><option value="">{t.select}</option>{[t.tl1, t.tl2, t.tl3, t.tl4].map((x) => <option key={x} value={x}>{x}</option>)}</select>)}
            </>}
      </div>
      {field("message", industryMode ? "What are you building? *" : `${t.message} *`, <textarea name="message" required minLength={10} maxLength={4000} rows={industryMode ? 4 : 6} placeholder={industryMode ? "Describe your project and operational challenges..." : undefined} className={input} />)}
      <div aria-hidden className="absolute -start-[9999px] h-0 w-0 overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {message && <p role="alert" className="text-sm text-red-500">{message}</p>}
      <button disabled={state === "sending"} className="rounded-xl bg-primary px-6 py-3 font-medium text-white hover:opacity-90 disabled:opacity-60">{state === "sending" ? t.sending : industryMode ? "Tell us about your industry" : t.send}</button>
    </form>
  );
}
