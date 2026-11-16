"use client";

import { useRef, useState } from "react";
import { ArrowRight, BookOpen, Check, Circle, FileText, Sparkles, WandSparkles } from "lucide-react";
import { ScrollTrigger, useGSAP } from "@/lib/motion/gsap";

const tabs = ["Configure", "Ask & compare", "Teach AI", "Library"];

export function ResponseStudioStory() {
  const windowRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  const [activeTab, setActiveTab] = useState(0);

  useGSAP(() => {
    const article = windowRef.current?.closest<HTMLElement>(".feature-story-studio");
    if (!article || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const copy = article.querySelector<HTMLElement>(".feature-story-copy");
    const visual = windowRef.current?.parentElement;
    if (!copy || !visual) return;
    const mobile = window.matchMedia("(max-width: 680px)").matches;
    const stickyTop = () => parseFloat(getComputedStyle(visual).top);
    const trigger = ScrollTrigger.create({
      trigger: article,
      start: () => article.getBoundingClientRect().top + window.scrollY + parseFloat(getComputedStyle(article).paddingTop) + (mobile ? copy.offsetHeight + parseFloat(getComputedStyle(article).rowGap) : 0) - stickyTop(),
      endTrigger: article,
      end: mobile ? "bottom bottom" : () => article.getBoundingClientRect().top + window.scrollY + article.offsetHeight - parseFloat(getComputedStyle(article).paddingBottom) - visual.offsetHeight - stickyTop(),
      onUpdate: (self) => setActiveTab(Math.min(3, Math.floor(self.progress * 4))),
    });
    triggerRef.current = trigger;
    return () => {
      triggerRef.current = null;
      trigger.kill();
    };
  }, { scope: windowRef });

  function selectTab(index: number) {
    setActiveTab(index);
    const trigger = triggerRef.current;
    if (trigger) {
      window.scrollTo({ top: trigger.start + (trigger.end - trigger.start) * ((index + 0.5) / 4), behavior: "smooth" });
    }
  }

  return (
    <div className="story-window story-studio-window" ref={windowRef}>
      <div className="story-window-bar">
        <span className="story-brand-mark" aria-label="SmartyAI"><span>S</span></span>
        <span>RESPONSE STUDIO</span>
        <span className="story-window-status"><Circle size={7} fill="currentColor" /> READY</span>
      </div>
      <div className="story-studio-tabs" role="tablist" aria-label="Response Studio walkthrough">
        {tabs.map((tab, index) => (
          <button key={tab} type="button" role="tab" id={`studio-tab-${index}`} aria-selected={activeTab === index} aria-controls={`studio-panel-${index}`} tabIndex={activeTab === index ? 0 : -1} onClick={() => selectTab(index)} onKeyDown={(event) => {
            const nextIndex = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : null;
            if (nextIndex !== null) {
              event.preventDefault();
              selectTab(nextIndex);
              document.getElementById(`studio-tab-${nextIndex}`)?.focus();
            }
          }}>
            <span className="story-tab-number">0{index + 1}</span>{tab}
          </button>
        ))}
      </div>
      <div className="story-studio-progress" aria-hidden="true"><span style={{ width: `${(activeTab + 1) * 25}%` }} /></div>
      <div className="story-studio-stage">
        <section className="story-studio-panel" id="studio-panel-0" role="tabpanel" aria-labelledby="studio-tab-0" data-position={activeTab === 0 ? "active" : "past"} aria-hidden={activeTab !== 0} inert={activeTab !== 0}>
          <div className="story-panel-heading"><span className="story-panel-icon"><FileText size={17} /></span><div><p className="story-micro-label">01 / CONFIGURE</p><h3>Start with your context.</h3></div></div>
          <p className="story-panel-intro">Set the foundation for answers that sound like you.</p>
          <div className="story-config-grid">
            <div className="story-config-item"><span>YOUR EXPERIENCE</span><strong>Resume & background</strong><small><Check size={12} /> Context ready</small></div>
            <div className="story-config-item"><span>THE OPPORTUNITY</span><strong>Role & job description</strong><small><Check size={12} /> Role aligned</small></div>
            <div className="story-config-item"><span>ANSWER STYLE</span><strong>Clear · concise · natural</strong><small><Check size={12} /> Your preference</small></div>
          </div>
          <div className="story-panel-callout"><span>CONTEXT FIRST</span><strong>Ground every practice answer in what you actually did.</strong></div>
        </section>

        <section className="story-studio-panel" id="studio-panel-1" role="tabpanel" aria-labelledby="studio-tab-1" data-position={activeTab === 1 ? "active" : activeTab > 1 ? "past" : "future"} aria-hidden={activeTab !== 1} inert={activeTab !== 1}>
          <div className="story-panel-heading"><span className="story-panel-icon"><Sparkles size={17} /></span><div><p className="story-micro-label">02 / ASK & COMPARE</p><h3>See the difference.</h3></div></div>
          <div className="story-question"><span>PRACTICE QUESTION</span><strong>Tell me about a difficult stakeholder.</strong></div>
          <div className="story-compare-grid">
            <div className="story-compare-item"><span>YOUR FIRST DRAFT</span><p>“We disagreed on priorities, so I worked with them to find a way forward.”</p></div>
            <div className="story-compare-item story-compare-improved"><span><WandSparkles size={12} /> REFINED VERSION</span><p>“I aligned the team around a shared success measure, clarified the trade-offs, and kept the project moving without losing trust.”</p></div>
          </div>
          <div className="story-panel-callout"><span>COMPARE</span><strong>Keep the meaning. Make the answer sharper.</strong></div>
        </section>

        <section className="story-studio-panel" id="studio-panel-2" role="tabpanel" aria-labelledby="studio-tab-2" data-position={activeTab === 2 ? "active" : activeTab > 2 ? "past" : "future"} aria-hidden={activeTab !== 2} inert={activeTab !== 2}>
          <div className="story-panel-heading"><span className="story-panel-icon"><WandSparkles size={17} /></span><div><p className="story-micro-label">03 / TEACH AI</p><h3>Make it yours.</h3></div></div>
          <div className="story-answer-card">
            <p className="story-micro-label"><Sparkles size={12} /> APPROVED ANSWER · BEHAVIORAL</p>
            <h3>Tell me about a difficult stakeholder.</h3>
            <p>“I aligned the team around a shared success measure, clarified the trade-offs, and kept the project moving without losing trust.”</p>
            <div className="story-answer-foot"><span><Check size={12} /> Your words, approved by you</span><span>Saved to Library <ArrowRight size={12} /></span></div>
          </div>
          <div className="story-panel-callout"><span>YOUR VOICE</span><strong>Approved examples guide related new answers.</strong></div>
        </section>

        <section className="story-studio-panel" id="studio-panel-3" role="tabpanel" aria-labelledby="studio-tab-3" data-position={activeTab === 3 ? "active" : "future"} aria-hidden={activeTab !== 3} inert={activeTab !== 3}>
          <div className="story-panel-heading"><span className="story-panel-icon"><BookOpen size={17} /></span><div><p className="story-micro-label">04 / LIBRARY</p><h3>Ready when you are.</h3></div></div>
          <p className="story-panel-intro">Your approved answers, organized for instant reference.</p>
          <div className="story-library-list">
            <div className="story-library-row"><span><small>BEHAVIORAL · APPROVED</small><strong>Tell me about a difficult stakeholder.</strong></span><ArrowRight size={16} /></div>
            <div className="story-library-answer">“I aligned the team around a shared success measure, clarified the trade-offs, and kept the project moving without losing trust.”</div>
            <div className="story-library-row story-library-secondary"><span><small>YOUR EXAMPLES</small><strong>Answers you choose to keep</strong></span><Check size={15} /></div>
          </div>
          <div className="story-panel-callout"><span>INSTANT REFERENCE</span><strong>No generation request to open a saved answer.</strong></div>
        </section>
      </div>
      <div className="story-studio-bottom"><span>THE RESPONSE STUDIO FLOW</span><span>0{activeTab + 1} / 04</span></div>
    </div>
  );
}