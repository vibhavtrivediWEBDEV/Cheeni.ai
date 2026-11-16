import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import type { Plan } from "@/lib/api";

type PricingPlansProps = {
  plans: Plan[];
};

export function PricingPlans({ plans }: PricingPlansProps) {
  if (!plans.length) {
    return (
      <div className="mt-10 border border-white/10 p-6 text-sm text-[#aaa397]">
        Live plan details are temporarily unavailable. Please retry before purchasing.
      </div>
    );
  }

  return (
    <>
      <div className="home-pricing-grid">
        {plans.map((plan) => {
          const featured = plan.key === "monthly";
          const features = plan.key === "trial" ? [
            { title: `${plan.trialRequestLimit} free AI answers`, detail: "One-time trial allowance. No payment card required." },
            { title: "Complete answers", detail: "Answers follow your Response Studio preferences." },
            { title: "Desktop interview workspace", detail: "Try the overlay and supported capture controls." },
          ] : [
            { title: `${plan.dailyCreditLimit.toLocaleString("en-IN")} token credits per day`, detail: `AI responses billed by actual prompt + response tokens (${plan.tokensPerCredit} tokens per credit) · Screenshot ${plan.creditCosts.screenshot} · Mic ${plan.creditCosts.microphone} · System audio ${plan.creditCosts["system-audio"]}` },
            { title: "Capture-protected overlay", detail: "Requests OS capture exclusion; results vary by platform and sharing app" },
            { title: "Custom AI behavior", detail: "Tune behavioral, technical, and response preferences" },
            { title: `${plan.atsResumeLimit} ATS ${plan.atsResumeLimit === 1 ? "improvement" : "improvements"}`, detail: "Optimize against a target job description" },
          ];
          return (
            <article key={plan.key} className={`home-pricing-card${featured ? " featured" : ""}`}>
              {featured && <span className="home-pricing-badge">Most popular</span>}
              <div className="home-pricing-card-head">
                <p className="home-pricing-name">{plan.name}</p>
                <p className="home-pricing-duration">{plan.key === "trial" ? "20 AI requests · no card required" : `${plan.durationDays} days access`}</p>
                <p className="home-pricing-price">{plan.key === "trial" ? "Free" : <><span>₹</span>{plan.price.toLocaleString("en-IN")}</>}</p>
                {plan.key !== "trial" && <p className="home-pricing-credit-count"><strong>{plan.dailyCreditLimit.toLocaleString("en-IN")}</strong> token credits per day</p>}
                <p className="home-pricing-description">{plan.description}</p>
              </div>
              <div className="home-pricing-features">
                <p>Available now</p>
                {features.map((feature) => (
                  <div key={feature.title} className="home-pricing-feature">
                    <Check size={15} aria-hidden="true" />
                    <span><strong>{feature.title}</strong><small>{feature.detail}</small></span>
                  </div>
                ))}
              </div>
              <Link href={plan.key === "trial" ? "/register?plan=trial" : `/register?plan=${plan.key}`} className="home-pricing-cta">{plan.key === "trial" ? "Start free trial" : `Choose ${plan.name}`}<ArrowRight size={15} /></Link>
            </article>
          );
        })}
      </div>
      <p className="home-pricing-note">The 20-answer trial is free and does not require checkout. Paid access is a one-time payment with no automatic renewal.</p>
    </>
  );
}