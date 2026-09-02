"use client";

import { useEffect, useState } from "react";
import { BriefcaseBusiness, Cloud, FileText, RefreshCw } from "lucide-react";
import { PageHeading } from "@/components/dashboard-ui";
import { apiRequest, type JsonValue, type ProfileContext } from "@/lib/api";

function formatLabel(value: string) {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/^./, (letter) => letter.toUpperCase());
}

function formatDate(value: string | null) {
  if (!value) return "Not synced";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function DataValue({ value }: { value: JsonValue }) {
  if (value === null || value === "") return <span className="text-[#625d55]">Not provided</span>;
  if (Array.isArray(value)) {
    if (!value.length) return <span className="text-[#625d55]">None</span>;
    return <div className="grid gap-2">{value.map((item, index) => <div key={index} className="border-l border-white/10 pl-4"><DataValue value={item} /></div>)}</div>;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value);
    if (!entries.length) return <span className="text-[#625d55]">None</span>;
    return <dl className="grid gap-4">{entries.map(([key, item]) => <div key={key}><dt className="mb-1 text-[10px] font-bold uppercase tracking-[.12em] text-[#777066]">{formatLabel(key)}</dt><dd className="text-sm leading-6 text-[#d6cfc3]"><DataValue value={item} /></dd></div>)}</dl>;
  }
  return <span className="whitespace-pre-wrap wrap-break-word">{String(value)}</span>;
}

export default function ContextPage() {
  const [context, setContext] = useState<ProfileContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadContext() {
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest<{ context: ProfileContext }>("/api/profile/context");
      setContext(result.context);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load your profile");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest<{ context: ProfileContext }>("/api/profile/context")
      .then((result) => { if (active) setContext(result.context); })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : "Unable to load your profile"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <><div className="flex max-w-5xl items-start justify-between gap-4"><PageHeading eyebrow="User profile" title="Your interview context" description="Resume extraction and job-description data synced by your SmartyAI desktop app." /><button type="button" onClick={loadContext} disabled={loading} title="Refresh profile" className="mt-6 grid h-10 w-10 shrink-0 place-items-center border border-white/15 text-[#aaa397] hover:text-white disabled:opacity-50"><RefreshCw size={17} className={loading ? "animate-spin" : ""} /></button></div>{error && <p role="alert" className="mb-5 max-w-5xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-300">{error}</p>}{loading && !context ? <div className="max-w-5xl border border-white/10 bg-[#12120f] p-8 text-sm text-[#8f887d]">Loading profile data...</div> : <div className="grid max-w-5xl gap-5"><section className="border border-white/10 bg-[#12120f]"><div className="flex flex-col gap-3 border-b border-white/10 p-6 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3"><FileText className="text-gold" size={20} /><div><h2 className="font-bold">Extracted resume</h2><p className="mt-1 text-xs text-[#777066]">{context?.resume ? `Synced ${formatDate(context.resume.syncedAt)}` : "No resume has been synced"}</p></div></div>{context?.resume?.source && <span className="flex items-center gap-2 text-[11px] text-[#777066]"><Cloud size={14} />{context.resume.source}</span>}</div><div className="p-6 md:p-8">{context?.resume ? <DataValue value={context.resume.data} /> : <p className="text-sm leading-6 text-[#8f887d]">Upload a resume in the desktop app while signed in. The complete extraction response will appear here.</p>}</div></section><section className="border border-white/10 bg-[#12120f]"><div className="flex items-center gap-3 border-b border-white/10 p-6"><BriefcaseBusiness className="text-gold" size={20} /><div><h2 className="font-bold">Job description</h2><p className="mt-1 text-xs text-[#777066]">{context?.jobDescription ? `Synced ${formatDate(context.jobDescription.syncedAt)}` : "No job description has been synced"}</p></div></div><div className="p-6 md:p-8">{context?.jobDescription ? <p className="whitespace-pre-wrap text-sm leading-7 text-[#d6cfc3]">{context.jobDescription.text}</p> : <p className="text-sm leading-6 text-[#8f887d]">Add a target job description in the desktop app to make it available in this account.</p>}</div></section></div>}</>;
}