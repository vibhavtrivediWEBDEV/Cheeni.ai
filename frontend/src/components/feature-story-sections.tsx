import {
  ArrowRight,
  AudioLines,
  Check,
  Code2,
  GraduationCap,
  Mic,
  MonitorPlay,
  MonitorUp,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { MarketingPage } from "@/content/pages";
import { ResponseStudioStory } from "./response-studio-story";

type FeatureSection = MarketingPage["sections"][number];

const storyTypes = ["studio", "recording", "overlay", "workflow"] as const;

const workflowGroups = [
  { title: "Live classes", hint: "Keep your notes beside the call", icon: Users, tools: [["Zoom", "Z", "zoom"], ["Teams", "T", "teams"], ["Meet", "M", "meet"], ["Webex", "W", "webex"]] },
  { title: "Recorded lectures", hint: "Review material at your pace", icon: MonitorPlay, tools: [["YouTube", "Y", "video"], ["Coursera", "C", "course"], ["Udemy", "U", "course"], ["Khan Academy", "K", "meet"]] },
  { title: "Coding practice", hint: "Work through problems in your browser", icon: Code2, tools: [["LeetCode", "L", "code"], ["HackerRank", "H", "meet"], ["CodeSignal", "S", "teams"], ["Replit", "R", "code"]] },
  { title: "Mock interviews", hint: "Rehearse with familiar call tools", icon: GraduationCap, tools: [["Zoom", "Z", "zoom"], ["Teams", "T", "teams"], ["Meet", "M", "meet"], ["Browser calls", "B", "video"]] },
] as const;

const workflowSteps = [
  { title: "Prepare context", body: "Add the material you want to use." },
  { title: "Listen with consent", body: "Control when audio capture starts." },
  { title: "Use your answer", body: "Review the draft and say it your way." },
];

const homeWorkflowDescription = "Keep your desktop workspace beside classes, course sites, coding practice, and mock interviews. These are examples of tools you can use, not platform integrations. Audio and sharing behavior depend on your OS, permissions, and setup.";
const homeWorkflowBullets = [
  "Live classes and mock interviews",
  "Recorded lectures and course sites",
  "Coding practice in a desktop browser",
  "Check capture and screen-sharing behavior in your setup",
];

export function FeatureStorySections({
  sections,
  home = false,
}: {
  sections: FeatureSection[];
  home?: boolean;
}) {
  return (
    <section className={`feat ure-stories ${home ? "feature-stories-home" : ""}`}>
      <div className="feature-stories-inner">
        {sections.map((section, index) => {
          const isHomeWorkflow = home && index === 3;
          const bullets = isHomeWorkflow ? homeWorkflowBullets : section.bullets;
          return (
          <article id={index === 0 ? "response-studio" : undefined} className={`feature-story feature-story-${storyTypes[index % storyTypes.length]}`} key={section.title} data-reveal>
            <div className="feature-story-copy">
              <p className="feature-story-kicker">PRODUCT / 0{index + 1}</p>
              <h2 className="display-type">{section.title}</h2>
              <p className="feature-story-description">{isHomeWorkflow ? homeWorkflowDescription : section.body}</p>
              {bullets && (
                <ul className="feature-story-points">
                  {bullets.map((bullet) => (
                    <li key={bullet}><Check size={15} />{bullet}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="feature-story-visual" aria-label={`${section.title} product preview`}>
              <StoryVisual type={storyTypes[index % storyTypes.length]} home={home} />
            </div>
          </article>
          );
        })}
      </div>
      {!home && (
        <div className="feature-stories-cta luxury-marketing-cta mx-auto mt-8 flex max-w-300 flex-col justify-between gap-6 border-t border-gold/30 px-5 pt-8 sm:flex-row sm:items-center md:px-0">
          <p className="display-type text-3xl font-semibold">See SmartyAI on your desktop.</p>
          <Link href="/downloads" className="flex w-fit items-center gap-2 bg-gold px-5 py-3 text-sm font-bold text-black">View downloads <ArrowRight size={16} /></Link>
        </div>
      )}
    </section>
  );
}

function StoryVisual({ type, home }: { type: (typeof storyTypes)[number]; home: boolean }) {
  if (type === "studio") {
    return <ResponseStudioStory />;
  }

  if (type === "recording") {
    return (
      <div className="story-window story-recording-window">
        <div className="story-window-bar"><Brand /><span>SESSION RECORDING</span><span className="story-recording-live"><i /> RECORDING</span></div>
        <div className="story-source-row">
          <div><span className="story-source-icon"><Mic size={16} /></span><span><b>Your microphone</b><small>Candidate · separate track</small></span><Check size={14} /></div>
          <div><span className="story-source-icon story-source-system"><AudioLines size={17} /></span><span><b>System audio</b><small>Interviewer · separate track</small></span><Check size={14} /></div>
        </div>
        <div className="story-waveform" aria-hidden="true">{Array.from({ length: 44 }, (_, index) => <i key={index} style={{ "--bar": `${12 + ((index * 17 + index * index * 3) % 47)}%` } as React.CSSProperties} />)}</div>
        <div className="story-transcript"><span>INTERVIEWER · 10:42:16</span><p>How did you decide what to prioritize when the deadline changed?</p></div>
        <div className="story-recording-foot"><ShieldCheck size={13} /> Consent confirmed · audio sources shown</div>
      </div>
    );
  }

  if (type === "overlay") {
    return (
      <div className="story-desktop-scene">
        <div className="story-desktop-title"><span>YOUR DESKTOP</span><span>SMARTYAI · CLEARLY IDENTIFIED</span></div>
        <div className="story-meeting-window">
          <div className="story-meeting-bar"><i /><i /><i /><span>Interview workspace</span></div>
          <div className="story-meeting-content"><span>QUESTION</span><strong>Walk me through a project you owned end to end.</strong><div className="story-meeting-lines"><i /><i /><i /></div></div>
        </div>
        <div className="story-overlay-window">
          <div className="story-overlay-bar"><Brand /><span>SMARTYAI</span><span className="story-overlay-dot" /></div>
          <div className="story-overlay-status"><ShieldCheck size={13} /> Capture protection varies by OS and app</div>
          <div className="story-overlay-answer"><span>ANSWER DRAFT</span><p>“I owned the release from planning through rollout. When our deadline moved up, I...”</p></div>
          <div className="story-overlay-controls"><span><Mic size={13} /> Mic</span><span><AudioLines size={13} /> Audio</span><span><MonitorUp size={13} /> Screen</span></div>
        </div>
        <div className="story-desktop-foot">Best-effort capture exclusion. Verify in your meeting setup.</div>
      </div>
    );
  }

  if (home) return <WorkflowVisual />;

  return (
    <div className="story-workflow-window">
      <div className="story-workflow-heading"><Brand /><span>ONE DESKTOP WORKSPACE</span></div>
      <div className="story-workflow-platforms" aria-label="Examples of meeting and coding tools">
        <span><b className="platform-zoom">Z</b>Zoom</span>
        <span><b className="platform-teams">T</b>Teams</span>
        <span><b className="platform-meet">M</b>Meet</span>
        <span><b className="platform-code"><Code2 size={15} /></b>Coding screens</span>
      </div>
      <div className="story-workflow-rule" />
      <div className="story-workflow-sequence">
        <span><i>01</i> Prepare context</span><b>→</b>
        <span><i>02</i> Listen with consent</span><b>→</b>
        <span><i>03</i> Use your answer</span>
      </div>
      <p className="story-workflow-note">A desktop companion for your existing workflow, not a meeting-platform integration. Availability depends on your OS and permissions.</p>
    </div>
  );
}

function WorkflowVisual() {
  return (
    <div className="story-workflow-window story-workflow-rich">
      <div className="story-workflow-heading"><Brand /><span>ONE DESKTOP WORKSPACE</span></div>
      <p className="story-workflow-lead">Your tools stay open. Your workspace stays beside them.</p>
      <div className="story-workflow-groups">
        {workflowGroups.map((group) => {
          const Icon = group.icon;
          return (
            <section className="story-workflow-group" key={group.title}>
              <div className="story-workflow-group-heading">
                <span className="story-workflow-group-icon"><Icon size={16} /></span>
                <span><strong>{group.title}</strong><small>{group.hint}</small></span>
              </div>
              <ul aria-label={`${group.title} examples`}>
                {group.tools.map(([name, letter, tone]) => (
                  <li key={name}><span className={`platform-chip platform-chip-${tone}`} aria-hidden="true">{letter}</span>{name}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <div className="story-workflow-flow" aria-label="How SmartyAI fits your workflow">
        {workflowSteps.map((step, index) => (
          <div className="story-workflow-step" key={step.title}>
            <span>0{index + 1}</span><strong>{step.title}</strong><small>{step.body}</small>
          </div>
        ))}
      </div>
      <div className="story-workflow-proof"><span><Mic size={13} /> Mic</span><span><AudioLines size={13} /> System audio</span><span><Check size={13} /> Consent first</span></div>
      <p className="story-workflow-note">Examples, not integrations or endorsements. Audio, overlay visibility, and screen sharing vary by OS, permissions, and the app you use. Check your setup before a session.</p>
    </div>
  );
}

function Brand() {
  return <span className="story-brand-mark" aria-label="SmartyAI"><span>S</span></span>;
}