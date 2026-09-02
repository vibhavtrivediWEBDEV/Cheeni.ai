import Link from "next/link";
import {
  ArrowRight,
  Check,
  Command,
  Mic,
  MonitorUp,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getPlans } from "@/lib/api";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

const capabilities = [
  "Context-aware AI chat",
  "Multi-display overlay",
  "Local macOS transcription",
  "Explicit capability controls",
];

export default async function Home() {
  const plans = await getPlans();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "SmartyAI",
    applicationCategory: "BusinessApplication",
    operatingSystem: "macOS 13+, Windows 10/11 x64",
    url: siteUrl,
    description:
      "A desktop conversation assistant with contextual AI chat, a multi-display overlay, and local macOS transcription and OCR.",
  };

  return (
    <main className="grain overflow-hidden bg-ink text-paper">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <section className="hero-grid relative min-h-[92svh] border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_38%,rgba(201,163,91,.15),transparent_28%)]" />
        <div className="relative z-10">
          <SiteHeader />
        </div>

        <div className="relative z-[1] mx-auto grid min-h-[calc(92svh-5rem)] max-w-[1440px] items-center gap-12 px-5 pb-16 pt-10 md:px-10 lg:grid-cols-[.85fr_1.15fr] lg:gap-16 lg:pb-20">
          <div className="reveal max-w-2xl">
            <p className="mb-5 flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-gold-bright">
              <Sparkles size={14} /> Built for high-stakes conversations
            </p>
            <h1 className="display-type text-[clamp(3.4rem,7vw,7.5rem)] font-semibold leading-[.82] tracking-normal text-[#fffaf0]">
              Stay present.
              <br />
              <span className="italic text-gold-bright">Answer clearly.</span>
            </h1>
            <p className="mt-8 max-w-xl text-base leading-7 text-[#bdb6a8] md:text-lg">
              SmartyAI brings your resume, job description, and live
              conversation context into a compact desktop overlay, so useful
              guidance is close without taking over the room.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href="/downloads"
                className="flex items-center gap-2 bg-[#f5f0e6] px-5 py-3 text-sm font-bold text-black transition hover:bg-white"
              >
                Download for desktop <ArrowRight size={16} />
              </Link>
              <Link
                href="/features"
                className="border border-white/20 px-5 py-3 text-sm font-bold text-white transition hover:border-gold/70"
              >
                Explore the product
              </Link>
            </div>
            <p className="mt-5 text-xs leading-5 text-[#817b70]">
              macOS 13+ and Windows 10/11. Capture exclusion is best effort and
              varies by OS and capture application.
            </p>
          </div>

          <div
            className="reveal reveal-late relative min-h-[440px] lg:min-h-[570px]"
            aria-label="SmartyAI product preview"
          >
            <div className="absolute inset-x-0 top-[6%] aspect-[16/10] overflow-hidden border border-white/10 bg-[#171714] shadow-2xl shadow-black/60">
              <div className="flex h-9 items-center gap-2 border-b border-white/10 px-4">
                <span className="h-2 w-2 rounded-full bg-[#665f52]" />
                <span className="h-2 w-2 rounded-full bg-[#665f52]" />
                <span className="h-2 w-2 rounded-full bg-gold" />
                <span className="ml-auto text-[10px] uppercase tracking-[.16em] text-[#736d62]">
                  Interview workspace
                </span>
              </div>
              <div className="grid h-[calc(100%-2.25rem)] grid-cols-[26%_1fr]">
                <aside className="border-r border-white/10 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[.15em] text-gold">
                    Context ready
                  </p>
                  <div className="mt-5 space-y-3 text-[11px] text-[#999185]">
                    <p className="border-l border-gold/60 pl-2 text-[#e8dfcf]">
                      Senior Product Role
                    </p>
                    <p className="pl-2">Resume · 4 pages</p>
                    <p className="pl-2">Job description</p>
                  </div>
                </aside>
                <div className="relative p-5 md:p-8">
                  <div className="mb-6 flex items-center gap-2 text-[10px] uppercase tracking-[.14em] text-[#8b8478]">
                    <Mic size={12} className="text-gold" /> Listening locally
                  </div>
                  <p className="max-w-md text-xs leading-5 text-[#aaa397] md:text-sm">
                    “Tell me about a time you aligned multiple teams around an
                    ambiguous goal.”
                  </p>
                  <div className="mt-6 border-l-2 border-gold bg-[#1d1b17] p-4 md:p-6">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-[.14em] text-gold">
                      Suggested structure
                    </p>
                    <p className="display-type text-lg leading-6 text-[#f5f0e6] md:text-2xl md:leading-8">
                      Lead with the shared outcome, then show how you turned
                      ambiguity into three measurable workstreams.
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute bottom-[3%] right-[-2%] w-[86%] border border-gold/40 bg-[#0e0e0c]/95 p-3 shadow-2xl backdrop-blur md:w-[76%] md:p-4">
              <div className="flex items-center gap-3">
                <Command size={14} className="text-gold" />
                <p className="text-xs text-[#d9d2c5]">
                  Ask about the conversation...
                </p>
                <span className="ml-auto border border-white/10 px-2 py-1 text-[9px] uppercase text-[#827b70]">
                  ⌘ Enter
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-white/10 bg-[#f5f0e6] text-black">
        <div className="mx-auto grid max-w-[1440px] grid-cols-2 md:grid-cols-4">
          {capabilities.map((item) => (
            <div
              key={item}
              className="flex min-h-20 items-center gap-3 border-r border-black/10 px-5 text-xs font-bold uppercase tracking-[.08em] last:border-r-0 md:px-8"
            >
              <Check size={15} />
              {item}
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-32">
        <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr]">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-gold">
              Designed around consent
            </p>
            <h2 className="display-type mt-4 max-w-xl text-5xl font-semibold leading-[.95] tracking-normal md:text-7xl">
              Power when you ask for it. Quiet when you do not.
            </h2>
          </div>
          <div className="grid gap-px border border-white/10 bg-white/10 sm:grid-cols-3">
            {[
              {
                icon: MonitorUp,
                title: "Flexible overlay",
                body: "Dock, resize, adjust opacity, and move across displays.",
              },
              {
                icon: Mic,
                title: "Local on macOS",
                body: "Bundled Whisper, Apple Vision OCR, and ScreenCaptureKit on macOS 13+.",
              },
              {
                icon: ShieldCheck,
                title: "Explicit control",
                body: "Sensitive desktop actions require capability grants and validated requests.",
              },
            ].map(({ icon: Icon, title, body }) => (
              <article key={title} className="bg-[#11110f] p-6 md:p-8">
                <Icon className="text-gold" size={22} />
                <h3 className="mt-8 text-sm font-bold text-[#fffaf0]">
                  {title}
                </h3>
                <p className="mt-3 text-sm leading-6 text-[#918a7e]">
                  {body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-[#11110f] px-5 py-20 md:px-10">
        <div className="mx-auto max-w-[1440px]">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.16em] text-gold">
                Plans from the SmartyAI service
              </p>
              <h2 className="display-type mt-3 text-5xl font-semibold tracking-normal">
                Choose your runway.
              </h2>
            </div>
            <Link
              href="/pricing"
              className="flex items-center gap-2 text-sm font-bold text-gold-bright"
            >
              Compare plan details <ArrowRight size={15} />
            </Link>
          </div>
          {plans.length ? (
            <div className="mt-10 grid gap-px border border-white/10 bg-white/10 md:grid-cols-4">
              {plans.map((plan) => (
                <article key={plan.key} className="bg-[#151411] p-6">
                  <p className="text-xs font-bold uppercase tracking-[.14em] text-[#9a9387]">
                    {plan.name}
                  </p>
                  <p className="display-type mt-5 text-4xl font-semibold">
                    ₹{plan.price}
                  </p>
                  <p className="mt-2 text-xs text-[#827b70]">
                    {plan.durationDays} days · {plan.quota.toLocaleString()}{" "}
                    messages
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-10 border border-white/10 p-6 text-sm text-[#aaa397]">
              Live plan details are temporarily unavailable. Account activation
              is currently handled manually in development.
            </div>
          )}
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
