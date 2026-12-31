import type { Metadata } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

const body = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"] });
const display = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Grow My Reviews", template: "%s · Grow My Reviews" },
  description: "Helps dental practices get more Google reviews. AI writes each request, you approve it.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} antialiased`}>
      <body className="min-h-dvh"><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
