"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useState } from "react";

const links = [
  ["Product", "/features"],
  ["Pricing", "/pricing"],
  ["Security", "/security"],
  ["Support", "/macos"],
  ["Downloads", "/downloads"],
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="border-b border-white/10 bg-[#0b0b0a]/95 text-paper backdrop-blur">
      <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between px-5 md:px-10">
        <Link href="/" className="display-type text-2xl font-bold tracking-normal">
          Smarty<span className="text-gold">AI</span>
        </Link>
        <nav className="hidden items-center gap-7 text-sm text-[#b9b2a6] md:flex" aria-label="Main navigation">
          {links.map(([label, href]) => <Link key={href} href={href} className="transition hover:text-white">{label}</Link>)}
        </nav>
        <div className="hidden items-center gap-4 sm:flex">
          <Link href="/login" className="text-sm text-[#c9c2b4]">Log in</Link>
          <Link href="/register" className="bg-gold px-4 py-2 text-sm font-bold text-black">Create account</Link>
        </div>
        <button type="button" className="p-2 md:hidden" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {open && (
        <nav className="grid border-t border-white/10 px-5 py-4 md:hidden" aria-label="Mobile navigation">
          {links.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)} className="border-b border-white/5 py-3 text-sm">{label}</Link>)}
          <div className="mt-4 flex gap-3"><Link href="/login" className="border border-white/20 px-4 py-2 text-sm">Log in</Link><Link href="/register" className="bg-gold px-4 py-2 text-sm font-bold text-black">Create account</Link></div>
        </nav>
      )}
    </header>
  );
}