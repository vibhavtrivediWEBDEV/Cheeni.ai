import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ),
  title: {
    default: "SmartyAI | Conversation intelligence, in the moment",
    template: "%s | SmartyAI",
  },
  description:
    "A privacy-conscious desktop conversation assistant with contextual AI, a multi-display overlay, and local macOS transcription and OCR.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "SmartyAI",
    description: "Conversation intelligence, in the moment.",
    type: "website",
    siteName: "SmartyAI",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${cormorant.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
