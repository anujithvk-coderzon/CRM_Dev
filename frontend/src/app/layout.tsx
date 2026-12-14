import type { Metadata } from "next";
import { Geist, Geist_Mono, Schibsted_Grotesk } from "next/font/google";
import AppToaster from "./_components/AppToaster";
import "./globals.css";

// Body & UI text
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Labels, small technical text
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Headings
const schibsted = Schibsted_Grotesk({
  variable: "--font-heading-face",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "CRM",
  description: "CRM",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${schibsted.variable}`}>
      <body>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
