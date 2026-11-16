"use client";

import Link from "next/link";
import { ArrowRight, KeyRound, MonitorDown } from "lucide-react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { PageHeading, Stat } from "@/components/dashboard-ui";

export default function DashboardPage() {
	const router = useRouter();
	const { user } = useAuth();
	useEffect(() => {
		if (user?.isAdmin) router.replace("/dashboard/admin");
	}, [router, user?.isAdmin]);
	if (!user || user.isAdmin) return null;
	const isFreeTrial = user.plan === "trial";
	const percent = user.dailyCreditLimit
		? Math.min((user.creditsUsed / user.dailyCreditLimit) * 100, 100)
		: 0;
	return (
		<>
			<PageHeading
				eyebrow="Account overview"
				title={`Good to see you, ${user.name || "there"}.`}
				description="Manage your access, AI usage, desktop connection, and interview context."
			/>
			<div className="grid gap-3 sm:grid-cols-3">
				<Stat label="Current plan" value={user.plan} detail={isFreeTrial ? "Free 20-answer trial" : "Paid access"} />
				{isFreeTrial ? (
					<Stat
						label="Free AI requests left"
						value={user.trialRequestsRemaining.toLocaleString()}
						detail={`${user.trialRequestsUsed} of ${user.trialRequestsLimit} used`}
					/>
				) : (
					<Stat
						label="Token credits left today"
						value={user.creditsRemaining.toLocaleString()}
						detail={`${user.creditsUsed.toLocaleString()} used`}
					/>
				)}
				<Stat
					label="Payment status"
					value={isFreeTrial ? "free trial" : user.payment?.status || "pending"}
					detail={
						user.payment?.provider === "razorpay"
							? "Verified by Razorpay"
							: isFreeTrial
							? "No payment required"
							: "Plan not activated"
					}
				/>
			</div>
			{!isFreeTrial && (
				<div className="mt-3 border border-white/10 bg-[#12120f] p-6">
					<div className="flex justify-between text-xs">
						<span>Daily token-credit usage</span>
						<span className="text-[#8f887d]">{Math.round(percent)}%</span>
					</div>
					<div className="mt-3 h-1.5 bg-white/10">
						<div className="h-full bg-gold" style={{ width: `${percent}%` }} />
					</div>
				</div>
			)}
			<div className="mt-8 grid gap-px border border-white/10 bg-white/10 md:grid-cols-2">
				<Link href="/dashboard/api-key" className="group bg-[#12120f] p-6">
					<KeyRound size={20} className="text-gold" />
					<h2 className="mt-6 font-bold">Connect the desktop app</h2>
					<p className="mt-2 text-sm leading-6 text-[#8f887d]">Copy the existing API key used by the chat service.</p>
					<span className="mt-5 flex items-center gap-2 text-xs font-bold text-gold">
						View key <ArrowRight size={14} />
					</span>
				</Link>
				<Link href="/dashboard/downloads" className="group bg-[#12120f] p-6">
					<MonitorDown size={20} className="text-gold" />
					<h2 className="mt-6 font-bold">Install SmartyAI</h2>
					<p className="mt-2 text-sm leading-6 text-[#8f887d]">Get the current macOS validation builds and review platform status.</p>
					<span className="mt-5 flex items-center gap-2 text-xs font-bold text-gold">
						Open downloads <ArrowRight size={14} />
					</span>
				</Link>
			</div>
		</>
	);
}