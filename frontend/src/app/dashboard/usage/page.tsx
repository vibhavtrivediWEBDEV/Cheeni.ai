"use client";

import { useAuth } from "@/components/auth-provider";
import { PageHeading, Stat } from "@/components/dashboard-ui";

export default function UsagePage() {
  const { user } = useAuth(); if (!user) return null;
  const remaining = Math.max(user.quota - user.messagesUsed, 0);
  const percent = user.quota ? Math.min((user.messagesUsed / user.quota) * 100, 100) : 0;
  return <><PageHeading eyebrow="Usage" title="Message quota" description="Usage reflects completed requests counted by the configured chat backend. A per-day or per-conversation breakdown is not available from the current API." /><div className="grid gap-3 sm:grid-cols-3"><Stat label="Messages used" value={user.messagesUsed.toLocaleString()} /><Stat label="Messages remaining" value={remaining.toLocaleString()} /><Stat label="Plan allowance" value={user.quota.toLocaleString()} /></div><div className="mt-3 border border-white/10 bg-[#12120f] p-6 md:p-8"><div className="flex items-baseline justify-between"><h2 className="font-bold">Current period</h2><span className="display-type text-3xl font-semibold">{Math.round(percent)}%</span></div><div className="mt-5 h-2 bg-white/10"><div className="h-full bg-gold" style={{ width: `${percent}%` }} /></div><p className="mt-4 text-xs leading-5 text-[#777066]">The API does not currently return period start/end dates or request history. This view intentionally shows aggregate quota only.</p></div></>;
}