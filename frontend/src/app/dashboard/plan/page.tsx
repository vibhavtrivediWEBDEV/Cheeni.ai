"use client";

import { useEffect, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { PageHeading } from "@/components/dashboard-ui";
import { apiRequest, Plan } from "@/lib/api";

export default function PlanPage() {
  const { user, refresh } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => { apiRequest<{ plans: Plan[] }>("/api/plans").then((data) => setPlans(data.plans)).catch((error) => setNotice(error.message)); }, []);

  async function activate(planKey: string) {
    setBusy(planKey); setNotice("");
    try {
      await apiRequest("/api/subscription/purchase", { method: "POST", body: JSON.stringify({ planKey }) });
      await refresh();
      setNotice("Manual development activation completed. No card was charged.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Activation failed"); }
    finally { setBusy(null); }
  }

  return <><PageHeading eyebrow="Subscription" title="My plan" description="Choose a server quota. The current backend performs immediate manual development activation; it does not process or verify a real payment." /><div className="grid gap-px border border-white/10 bg-white/10 md:grid-cols-2 xl:grid-cols-4">{plans.map((plan) => { const active = user?.plan === plan.key; return <article key={plan.key} className="bg-[#12120f] p-6"><div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-[.13em] text-gold">{plan.name}</p>{active && <span className="bg-gold/15 px-2 py-1 text-[10px] font-bold uppercase text-gold">Current</span>}</div><p className="display-type mt-5 text-4xl font-semibold">₹{plan.price}</p><p className="mt-2 text-xs text-[#777066]">{plan.durationDays} days · {plan.quota.toLocaleString()} messages</p><p className="mt-5 min-h-12 text-xs leading-5 text-[#918a7e]">{plan.description}</p><button type="button" disabled={active || busy !== null} onClick={() => activate(plan.key)} className="mt-6 flex w-full items-center justify-center gap-2 border border-gold/50 px-3 py-2.5 text-xs font-bold text-gold disabled:border-white/10 disabled:text-[#5f5a52]">{busy === plan.key ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}{active ? "Active plan" : "Activate manually"}</button></article>; })}</div>{notice && <p role="status" className="mt-5 border-l-2 border-gold bg-gold/5 px-4 py-3 text-sm text-[#c9c2b4]">{notice}</p>}<p className="mt-6 text-xs leading-5 text-[#777066]">Production checkout, payment provider callbacks, refunds, invoices, and payment verification are not implemented by the current backend.</p></>;
}