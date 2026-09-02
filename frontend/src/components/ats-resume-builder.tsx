"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, ChevronRight, Download, Eye, FileText, LoaderCircle, PencilLine, RefreshCw, Save, Sparkles, Upload, X } from "lucide-react";
import { PageHeading } from "@/components/dashboard-ui";
import { apiRequest, type ProfileContext } from "@/lib/api";
import { assessJobDescription, ATS_SCORE_VERSION, EMPTY_RESUME, introducesUnsupportedNumbers, resumeFromProfile, resumeFromText, scoreResume, type ATSResume } from "@/lib/ats";
import { downloadResumePdf, extractPdfText } from "@/lib/ats-pdf";

const SECTIONS = ["Personal", "Summary", "Skills", "Experience", "Education", "Projects", "Achievements", "Certifications", "Languages", "Links"] as const;
type Section = typeof SECTIONS[number];
type WorkspaceMode = "editor" | "view";
type ResumeOptimization = {
  optimizedResume: ATSResume;
  targetRole: string;
  summary: string;
  changes: Array<{ section: string; before: string; after: string; reason: string; keywordsAddressed: string[] }>;
  missingEvidenceQuestions: string[];
  prioritizedKeywords: string[];
  promptVersion: string;
  beforeScore: number;
  afterScore: number;
};

function lines(value: string) {
  return value.split("\n").map((item) => item.trim()).filter(Boolean);
}

function sectionProgress(section: Section, resume: ATSResume) {
  const values: Record<Section, unknown[]> = {
    Personal: [resume.name, resume.email, resume.phone, resume.location, resume.headline],
    Summary: [resume.summary],
    Skills: resume.skills,
    Experience: resume.experience,
    Education: resume.education,
    Projects: resume.projects.filter((project) => project.name || project.description),
    Achievements: resume.achievements,
    Certifications: resume.certifications,
    Languages: resume.languages,
    Links: resume.links,
  };
  const filled = values[section].filter(Boolean).length;
  return { filled, complete: section === "Personal" ? filled === 5 : filled > 0 };
}

export function ATSResumeBuilder() {
  const [resume, setResume] = useState<ATSResume>(EMPTY_RESUME);
  const [sourceResume, setSourceResume] = useState<ATSResume>(EMPTY_RESUME);
  const [jobDescription, setJobDescription] = useState("");
  const [section, setSection] = useState<Section>("Personal");
  const [mode, setMode] = useState<WorkspaceMode>("editor");
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [optimization, setOptimization] = useState<ResumeOptimization | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const jobDescriptionRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ context: ProfileContext }>("/api/profile/context").then(({ context }) => {
      if (!active) return;
      const accountResume = context.resume ? resumeFromProfile(context.resume.data) : EMPTY_RESUME;
      setSourceResume(accountResume);
      setResume(context.atsDraft?.data ? context.atsDraft.data as unknown as ATSResume : accountResume);
      setJobDescription(context.atsDraft?.jobDescription || context.jobDescription?.text || "");
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to load profile context.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const score = useMemo(() => scoreResume(resume, jobDescription), [resume, jobDescription]);
  const jobDescriptionAssessment = useMemo(() => assessJobDescription(jobDescription), [jobDescription]);
  const completedSections = useMemo(() => SECTIONS.filter((item) => sectionProgress(item, resume).complete).length, [resume]);
  const profileCompletion = Math.round((completedSections / SECTIONS.length) * 100);
  const saveDraft = async () => {
    setStatus(""); setError("");
    try {
      await apiRequest("/api/profile/resume/ats-draft", { method: "PUT", body: JSON.stringify({ draft: resume, jobDescription }) });
      setStatus("Draft saved to your account.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to save the draft."); }
  };
  const importPdf = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { setError("Choose a PDF resume."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("PDF must be 10 MB or smaller."); return; }
    setImporting(true); setError(""); setStatus("");
    try {
      const text = await extractPdfText(file);
      if (text.trim().length < 40) throw new Error("This PDF has little selectable text. Try a text-based PDF or use the structured editor.");
      const imported = resumeFromText(text);
      setResume(imported); setSourceResume(imported); setStatus(`Imported ${file.name} locally. Review the extracted fields before saving.`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The PDF could not be read."); }
    finally { setImporting(false); if (inputRef.current) inputRef.current.value = ""; }
  };
  const optimizeResume = async () => {
    if (!jobDescriptionAssessment.ready) {
      setError(jobDescriptionAssessment.guidance);
      jobDescriptionRef.current?.focus();
      jobDescriptionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const source = resume;
    setOptimization(null); setOptimizing(true); setError(""); setStatus("");
    try {
      const result = await apiRequest<Omit<ResumeOptimization, "beforeScore" | "afterScore">>("/api/resume/optimize", {
        method: "POST",
        body: JSON.stringify({ resume: source, jobDescription }),
      });
      if (introducesUnsupportedNumbers(JSON.stringify(result.optimizedResume), source)) throw new Error("The resume agent introduced an unsupported number and was blocked.");
      setOptimization({ ...result, beforeScore: scoreResume(source, jobDescription).total, afterScore: scoreResume(result.optimizedResume, jobDescription).total });
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to optimize this resume."); }
    finally { setOptimizing(false); }
  };
  const applyOptimization = () => {
    if (!optimization) return;
    setResume(optimization.optimizedResume);
    setOptimization(null);
    setStatus("ATS optimization applied. Verify every statement before saving or downloading.");
  };

  if (loading) return <div className="grid min-h-[55vh] place-items-center text-sm text-[#8f887d]"><LoaderCircle className="mr-2 inline animate-spin" size={18} />Loading resume workspace...</div>;
  return <div className="mx-auto max-w-[1680px]">
    <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-start">
      <PageHeading eyebrow="Resume builder" title="ATS resume workspace" description="Build a clean, structured resume and compare its language with one target job. Readiness is a transparent heuristic, not a universal ATS score or hiring guarantee." />
      <div className="flex flex-wrap gap-2 xl:pt-5">
        <div className="flex h-10 border border-white/15 bg-[#090908] p-1" role="group" aria-label="Resume workspace mode">
          <ModeButton active={mode === "editor"} icon={PencilLine} label="Editor" onClick={() => setMode("editor")} />
          <ModeButton active={mode === "view"} icon={Eye} label="View" onClick={() => setMode("view")} />
        </div>
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(event) => void importPdf(event.target.files?.[0])} />
        <ToolbarButton icon={importing ? LoaderCircle : Upload} label={importing ? "Reading PDF..." : "Upload PDF"} onClick={() => inputRef.current?.click()} disabled={importing} />
        <ToolbarButton icon={RefreshCw} label="Use account resume" onClick={() => { setResume(sourceResume); setStatus("Loaded the current account resume."); }} />
        <ToolbarButton icon={Save} label="Save draft" onClick={() => void saveDraft()} />
        <button type="button" onClick={() => void optimizeResume()} disabled={optimizing} className="inline-flex h-10 items-center gap-2 border border-gold/50 px-4 text-xs font-bold text-gold hover:border-gold hover:text-gold-bright disabled:cursor-not-allowed disabled:opacity-40">{optimizing ? <LoaderCircle className="animate-spin" size={15} /> : <Sparkles size={15} />}{optimizing ? "Optimizing..." : "Optimize with AI"}</button>
        <button type="button" onClick={() => downloadResumePdf(resume)} className="inline-flex h-10 items-center gap-2 bg-gold px-4 text-xs font-bold text-ink hover:bg-gold-bright"><Download size={15} />Download PDF</button>
      </div>
    </div>
    {(status || error) && <div role={error ? "alert" : "status"} className={`mb-5 border p-3 text-sm ${error ? "border-red-400/25 bg-red-400/5 text-red-300" : "border-emerald-400/20 bg-emerald-400/5 text-emerald-200"}`}>{error || status}</div>}
    {mode === "editor" ? <div className="ats-workspace-grid grid items-start gap-4 xl:grid-cols-[190px_minmax(0,1fr)]">
      <aside className="border border-white/10 bg-[#10100e] lg:sticky lg:top-5 lg:self-start">
        <div className="border-b border-white/10 p-4">
          <div className="flex items-center justify-between"><p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#8f887d]">Profile strength</p><span className="text-xs font-bold text-gold">{profileCompletion}%</span></div>
          <div className="mt-3 h-1.5 overflow-hidden bg-white/8"><div className="h-full bg-gold transition-[width] duration-500" style={{ width: `${profileCompletion}%` }} /></div>
          <p className="mt-2 text-[11px] leading-5 text-[#777066]">{completedSections} of {SECTIONS.length} sections started</p>
        </div>
        <nav className="grid grid-cols-2 gap-px bg-white/5 p-px sm:grid-cols-5 lg:grid-cols-1" aria-label="Resume sections">{SECTIONS.map((item) => {
          const progress = sectionProgress(item, resume);
          return <button key={item} type="button" onClick={() => setSection(item)} className={`group flex min-h-11 items-center justify-between gap-2 px-3 text-left text-xs transition ${section === item ? "bg-gold font-bold text-ink" : "bg-[#10100e] text-[#aaa397] hover:bg-white/8 hover:text-white"}`}><span>{item}</span><span className={`grid h-5 min-w-5 place-items-center text-[10px] ${section === item ? "text-ink/70" : progress.complete ? "text-emerald-300" : "text-[#625d55]"}`}>{progress.complete ? <Check size={13} /> : progress.filled || <ChevronRight size={13} />}</span></button>;
        })}</nav>
      </aside>
      <main className="ats-editor-light min-w-0 overflow-hidden border border-[#d9d6cd] bg-[#f5f3ed] text-[#171713]">
        <div className="flex items-center justify-between border-b border-[#d9d6cd] bg-white px-5 py-4 md:px-7"><div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#8b6823]">Resume details</p><h2 className="mt-1 text-xl font-bold">{section}</h2></div><div className="flex items-center gap-3"><button type="button" onClick={() => setMode("view")} className="inline-flex items-center gap-2 text-xs font-bold text-[#6c665c] hover:text-black"><Eye size={15} />Preview</button><FileText size={20} className="text-[#aaa49a]" /></div></div>
        <div className="min-h-111.5 p-5 md:p-8"><SectionEditor section={section} resume={resume} setResume={setResume} /></div>
        <div className="flex items-center justify-between border-t border-[#d9d6cd] bg-white px-5 py-3 text-[11px] text-[#777066] md:px-7"><span>Changes stay local until you save the draft.</span><button type="button" onClick={() => setSection(SECTIONS[Math.min(SECTIONS.indexOf(section) + 1, SECTIONS.length - 1)])} className="inline-flex items-center gap-1 font-bold text-[#8b6823]">Next section <ChevronRight size={13} /></button></div>
      </main>
      <aside className="ats-analysis-panel min-w-0 space-y-4 xl:col-span-2">
        <section className="border border-white/10 bg-[#12120f] p-5">
          <div className="flex items-center justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#8f887d]">{score.jobDescriptionReady ? "Target fit score" : "Resume health"} · {ATS_SCORE_VERSION}</p><p className="mt-2 text-xs leading-5 text-[#777066]">{score.jobDescriptionReady ? "Measured against the pasted role." : "General quality until a full job description is ready."}</p></div><div className="relative grid h-21 w-21 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(#e6c57a ${score.total * 3.6}deg, #2b2924 0deg)` }}><div className="grid h-16 w-16 place-items-center rounded-full bg-[#12120f]"><span className="text-xl font-bold">{score.total}<span className="text-[10px] text-[#777066]">/100</span></span></div></div></div>
        </section>
        <section className="border border-white/10 bg-[#12120f] p-5">
          <div className="flex items-center justify-between gap-3"><label className="text-[10px] font-bold uppercase tracking-[.14em] text-[#8f887d]" htmlFor="job-description">Target job description</label><span className={`text-[10px] font-bold ${jobDescriptionAssessment.ready ? "text-emerald-300" : "text-amber-200"}`}>{jobDescriptionAssessment.ready ? "Ready" : `${jobDescriptionAssessment.wordCount} words`}</span></div>
          <textarea ref={jobDescriptionRef} id="job-description" value={jobDescription} onChange={(event) => { setJobDescription(event.target.value); setError(""); }} rows={7} placeholder="Paste the responsibilities, qualifications, and requirements for one target role..." className={`ats-field mt-3 resize-y ${jobDescription.trim() && !jobDescriptionAssessment.ready ? "border-amber-300/50" : ""}`} />
          {!jobDescriptionAssessment.ready ? <p className="mt-3 flex gap-2 text-[11px] leading-5 text-amber-100/80"><AlertCircle className="mt-0.5 shrink-0" size={14} />{jobDescriptionAssessment.guidance} Fit keywords stay off until then.</p> : <p className="mt-3 text-[11px] text-[#8f887d]">{score.matchedKeywords.length} matched · {score.missingKeywords.length} missing. Add terms only when truthful.</p>}
          {score.jobDescriptionReady && <><KeywordList title="Matched" values={score.matchedKeywords} tone="matched" /><KeywordList title="Missing" values={score.missingKeywords} tone="missing" /></>}
          <button type="button" onClick={() => void optimizeResume()} disabled={optimizing} className="mt-5 flex h-11 w-full items-center justify-center gap-2 bg-gold px-4 text-xs font-bold text-ink hover:bg-gold-bright disabled:cursor-not-allowed disabled:opacity-50">{optimizing ? <LoaderCircle className="animate-spin" size={16} /> : <Sparkles size={16} />}{optimizing ? "Building review..." : "Run AI optimization"}</button>
          <div className="mt-3 grid grid-cols-3 border border-white/10 text-center text-[9px] font-bold uppercase tracking-[.08em] text-[#777066]"><span className="border-r border-white/10 px-1 py-2 text-gold">1 Analyze</span><span className="border-r border-white/10 px-1 py-2">2 Review</span><span className="px-1 py-2">3 Apply</span></div>
          <p className="mt-2 text-center text-[10px] leading-4 text-[#777066]">AI drafts edits. You choose “Apply optimized resume” after reviewing every change.</p>
        </section>
        <section className="border border-white/10 bg-[#12120f] p-5"><p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#8f887d]">Score breakdown</p><div className="mt-4 space-y-3">{Object.entries(score.categories).map(([name, category]) => <div key={name} title={category.explanation}><div className="mb-1.5 flex items-center justify-between text-[11px]"><span className="capitalize text-[#aaa397]">{name}</span><span className="font-bold">{category.score}<span className="text-[#625d55]">/{category.maximum}</span></span></div><div className="h-1 bg-white/8"><div className="h-full bg-gold" style={{ width: `${category.maximum ? (category.score / category.maximum) * 100 : 0}%` }} /></div></div>)}</div>{score.suggestions.length > 0 && <div className="mt-5 space-y-2 border-t border-white/10 pt-4">{score.suggestions.slice(0, 4).map((suggestion) => <p key={suggestion} className="border-l border-gold/50 pl-3 text-[11px] leading-5 text-[#aaa397]">{suggestion}</p>)}</div>}</section>
      </aside>
    </div> : <div className="grid items-start gap-5 xl:grid-cols-[minmax(600px,1fr)_320px]">
      <section className="min-w-0 border border-white/10 bg-[#090908] p-3 sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3"><div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-gold">Document preview</p><p className="mt-1 text-xs text-[#777066]">A4 layout · selectable text · single column</p></div><FileText size={19} className="text-[#777066]" /></div>
        <div className="overflow-x-auto pb-2"><ResumePreview resume={resume} fullPage /></div>
      </section>
      <aside className="space-y-5 xl:sticky xl:top-5">
        <section className="border border-white/10 bg-[#10100e] p-5"><div className="flex items-end justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#777066]">{jobDescription.trim() ? "Job-fit readiness" : "General readiness"} · {ATS_SCORE_VERSION}</p><p className="display-type mt-2 text-5xl font-semibold">{score.total}<span className="text-lg text-[#777066]">/100</span></p></div><span className={`mb-2 h-3 w-3 ${score.total >= 75 ? "bg-emerald-400" : score.total >= 50 ? "bg-amber-400" : "bg-red-400"}`} /></div><p className="mt-3 text-xs leading-5 text-[#777066]">A transparent readiness estimate, not a hiring guarantee.</p></section>
        <section className="border border-white/10 bg-[#12120f] p-5"><label className="ats-label" htmlFor="view-job-description">Target job description</label><textarea id="view-job-description" value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} rows={7} placeholder="Paste one target job description..." className="ats-field resize-y" /><p className="mt-2 text-[11px] text-[#777066]">{score.matchedKeywords.length} matched · {score.missingKeywords.length} missing</p><KeywordList title="Matched" values={score.matchedKeywords} tone="matched" /><KeywordList title="Missing" values={score.missingKeywords} tone="missing" /></section>
        <section className="border border-white/10 bg-[#12120f] p-5"><p className="ats-label">Priority improvements</p><div className="space-y-2">{score.suggestions.slice(0, 5).map((suggestion) => <p key={suggestion} className="border-l border-gold/50 pl-3 text-xs leading-5 text-[#aaa397]">{suggestion}</p>)}</div></section>
      </aside>
    </div>}
    {optimization && <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4 md:p-8"><div role="dialog" aria-modal="true" aria-labelledby="optimization-title" className="mx-auto w-full max-w-4xl border border-white/15 bg-[#151411] p-5 shadow-2xl md:p-7"><div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-gold">Dedicated resume agent · {optimization.promptVersion}</p><h2 id="optimization-title" className="mt-1 text-xl font-bold">ATS optimization review</h2><p className="mt-1 text-xs text-[#8f887d]">Target: {optimization.targetRole || "Role detected from job description"}</p></div><button type="button" title="Close" onClick={() => setOptimization(null)} className="p-2 text-[#8f887d] hover:text-white"><X size={18} /></button></div><div className="mt-5 grid grid-cols-2 gap-px bg-white/10"><div className="bg-[#10100e] p-4"><p className="ats-label">Before</p><p className="text-3xl font-bold">{optimization.beforeScore}<span className="text-sm text-[#777066]">/100</span></p></div><div className="bg-[#10100e] p-4"><p className="ats-label">After</p><p className="text-3xl font-bold text-emerald-300">{optimization.afterScore}<span className="text-sm text-[#777066]">/100</span></p><p className={`mt-1 text-xs ${optimization.afterScore > optimization.beforeScore ? "text-emerald-300" : "text-amber-200"}`}>{optimization.afterScore > optimization.beforeScore ? `+${optimization.afterScore - optimization.beforeScore} deterministic points` : "No deterministic score increase; review evidence gaps below"}</p></div></div><p className="mt-4 text-sm leading-6 text-[#aaa397]">{optimization.summary}</p><div className="mt-5 max-h-[42vh] space-y-3 overflow-y-auto pr-2">{optimization.changes.map((change, index) => <div key={`${change.section}-${index}`} className="border-l-2 border-gold/50 pl-4"><p className="text-[10px] font-bold uppercase text-gold">{change.section}</p><p className="mt-1 text-xs leading-5 text-[#777066] line-through">{change.before}</p><p className="mt-1 text-sm leading-6 text-white">{change.after}</p><p className="mt-1 text-xs text-[#8f887d]">{change.reason}</p></div>)}</div>{optimization.prioritizedKeywords.length > 0 && <p className="mt-5 text-xs leading-5 text-[#aaa397]"><strong className="text-white">Prioritized:</strong> {optimization.prioritizedKeywords.join(", ")}</p>}{optimization.missingEvidenceQuestions.length > 0 && <div className="mt-4 border border-amber-300/20 bg-amber-300/4 p-4"><p className="text-xs font-bold text-amber-200">Evidence needed before claiming these requirements</p>{optimization.missingEvidenceQuestions.map((question) => <p key={question} className="mt-2 text-xs leading-5 text-[#c9bfae]">{question}</p>)}</div>}<div className="mt-6 flex justify-end gap-2"><ToolbarButton icon={X} label="Reject" onClick={() => setOptimization(null)} /><button type="button" onClick={applyOptimization} className="inline-flex h-10 items-center gap-2 bg-gold px-4 text-xs font-bold text-ink"><Check size={15} />Apply optimized resume</button></div></div></div>}
  </div>;
}

function ModeButton({ active, icon: Icon, label, onClick }: { active: boolean; icon: typeof Eye; label: string; onClick: () => void }) { return <button type="button" aria-pressed={active} onClick={onClick} className={`inline-flex items-center gap-2 px-3 text-xs font-bold transition ${active ? "bg-paper text-ink" : "text-[#8f887d] hover:text-white"}`}><Icon size={14} />{label}</button>; }
function ToolbarButton({ icon: Icon, label, onClick, disabled }: { icon: typeof Save; label: string; onClick: () => void; disabled?: boolean }) { return <button type="button" onClick={onClick} disabled={disabled} className="inline-flex h-10 items-center gap-2 border border-white/15 px-3 text-xs font-bold text-[#aaa397] hover:border-white/30 hover:text-white disabled:opacity-50"><Icon size={15} className={label.includes("...") ? "animate-spin" : ""} />{label}</button>; }
function Field({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) { return <label className="block"><span className="ats-label">{label}</span><input type={type} value={value} onChange={(event) => onChange(event.target.value)} className="ats-field" /></label>; }
function ListField({ label, values, onChange }: { label: string; values: string[]; onChange: (values: string[]) => void }) { return <label className="block"><span className="ats-label">{label}</span><textarea value={values.join("\n")} onChange={(event) => onChange(lines(event.target.value))} rows={Math.max(7, Math.min(16, values.length + 3))} className="ats-field resize-y" placeholder="One item per line" /></label>; }

function SectionEditor({ section, resume, setResume }: { section: Section; resume: ATSResume; setResume: React.Dispatch<React.SetStateAction<ATSResume>> }) {
  const set = <Key extends keyof ATSResume>(field: Key, value: ATSResume[Key]) => setResume((current) => ({ ...current, [field]: value }));
  if (section === "Personal") return <div className="grid gap-5 sm:grid-cols-2"><Field label="Full name" value={resume.name} onChange={(value) => set("name", value)} /><Field label="Professional headline" value={resume.headline} onChange={(value) => set("headline", value)} /><Field label="Email" type="email" value={resume.email} onChange={(value) => set("email", value)} /><Field label="Phone" type="tel" value={resume.phone} onChange={(value) => set("phone", value)} /><div className="sm:col-span-2"><Field label="Location" value={resume.location} onChange={(value) => set("location", value)} /></div></div>;
  if (section === "Summary") return <div><label><span className="ats-label">Professional summary</span><textarea value={resume.summary} onChange={(event) => set("summary", event.target.value)} rows={10} className="ats-field resize-y" /></label></div>;
  if (section === "Skills") return <ListField label="Skills" values={resume.skills} onChange={(value) => set("skills", value)} />;
  if (section === "Experience") return <ListField label="Experience entries or achievement bullets" values={resume.experience} onChange={(value) => set("experience", value)} />;
  if (section === "Education") return <ListField label="Education entries" values={resume.education} onChange={(value) => set("education", value)} />;
  if (section === "Achievements") return <ListField label="Achievements" values={resume.achievements} onChange={(value) => set("achievements", value)} />;
  if (section === "Certifications") return <ListField label="Certifications" values={resume.certifications} onChange={(value) => set("certifications", value)} />;
  if (section === "Languages") return <ListField label="Languages" values={resume.languages} onChange={(value) => set("languages", value)} />;
  if (section === "Links") return <ListField label="Links (Platform | URL)" values={resume.links.map((link) => `${link.platform} | ${link.url}`)} onChange={(values) => set("links", values.map((item) => { const [platform, ...url] = item.split("|"); return { platform: platform.trim() || "Link", url: url.join("|").trim() }; }).filter((link) => link.url))} />;
  return <div className="space-y-5">{resume.projects.map((project, index) => <div key={index} className="border border-white/10 p-4"><div className="grid gap-4"><Field label="Project name" value={project.name} onChange={(value) => set("projects", resume.projects.map((item, itemIndex) => itemIndex === index ? { ...item, name: value } : item))} /><label><span className="ats-label">Description</span><textarea value={project.description} onChange={(event) => set("projects", resume.projects.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item))} rows={4} className="ats-field resize-y" /></label><Field label="Technologies (comma separated)" value={project.technologies.join(", ")} onChange={(value) => set("projects", resume.projects.map((item, itemIndex) => itemIndex === index ? { ...item, technologies: value.split(",").map((part) => part.trim()).filter(Boolean) } : item))} /></div><button type="button" onClick={() => set("projects", resume.projects.filter((_, itemIndex) => itemIndex !== index))} className="mt-3 text-xs text-red-300">Remove project</button></div>)}<button type="button" onClick={() => set("projects", [...resume.projects, { name: "", description: "", technologies: [], links: [] }])} className="border border-white/15 px-4 py-2 text-xs font-bold text-[#aaa397] hover:text-white">Add project</button></div>;
}

function KeywordList({ title, values, tone }: { title: string; values: string[]; tone: "matched" | "missing" }) { return <div className="mt-4"><p className="ats-label">{title}</p><div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">{values.length ? values.map((value) => <span key={value} className={`px-2 py-1 text-[10px] ${tone === "matched" ? "bg-emerald-400/10 text-emerald-200" : "bg-amber-400/10 text-amber-100"}`}>{value}</span>) : <span className="text-xs text-[#625d55]">None</span>}</div></div>; }
function ResumePreview({ resume, fullPage = false }: { resume: ATSResume; fullPage?: boolean }) {
  const sectionClass = fullPage ? "mt-7" : "mt-5";
  const headingClass = fullPage ? "text-[11px]" : "text-[10px]";
  const bodyClass = fullPage ? "text-[11px] leading-[1.65]" : "text-[9px] leading-4";
  const list = (title: string, values: string[]) => values.length ? <section className={sectionClass}><h3 className={`border-b border-black/30 pb-1 font-bold uppercase tracking-[.12em] ${headingClass}`}>{title}</h3><ul className={`mt-2 space-y-1 ${bodyClass}`}>{values.map((value, index) => <li key={index}>• {value}</li>)}</ul></section> : null;
  return <article className={`mx-auto bg-[#f4f1e9] text-[#171713] shadow-[0_24px_70px_rgba(0,0,0,.45)] ${fullPage ? "min-h-280.75 w-full max-w-198.5 p-8 sm:p-12 md:p-16" : "min-h-147.5 p-7"}`}>
    <h2 className={`font-serif font-bold ${fullPage ? "text-4xl" : "text-2xl"}`}>{resume.name || "Your Name"}</h2>
    <p className={`mt-1 font-bold ${fullPage ? "text-sm" : "text-xs"}`}>{resume.headline}</p>
    <p className={`mt-1 ${fullPage ? "text-[11px]" : "text-[9px]"}`}>{[resume.email, resume.phone, resume.location].filter(Boolean).join(" | ")}</p>
    {resume.summary && <section className={sectionClass}><h3 className={`border-b border-black/30 pb-1 font-bold uppercase tracking-[.12em] ${headingClass}`}>Professional Summary</h3><p className={`mt-2 whitespace-pre-wrap ${bodyClass}`}>{resume.summary}</p></section>}
    {resume.skills.length > 0 && <section className={sectionClass}><h3 className={`border-b border-black/30 pb-1 font-bold uppercase tracking-[.12em] ${headingClass}`}>Skills</h3><p className={`mt-2 ${bodyClass}`}>{resume.skills.join(" • ")}</p></section>}
    {list("Experience", resume.experience)}{list("Education", resume.education)}
    {resume.projects.length > 0 && <section className={sectionClass}><h3 className={`border-b border-black/30 pb-1 font-bold uppercase tracking-[.12em] ${headingClass}`}>Projects</h3>{resume.projects.map((project, index) => <div key={index} className={`mt-2 ${bodyClass}`}><strong>{project.name}</strong><p>{project.description}</p></div>)}</section>}
    {list("Achievements", resume.achievements)}{list("Certifications", resume.certifications)}{list("Languages", resume.languages)}
  </article>;
}