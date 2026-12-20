import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Same typeface as restaurant-os; exposed as --font-inter for the design tokens.
const CANVAS = "#f3f3f1";
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: "life-os",
  description: "Personal operating system: tasks, agents, notes.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: CANVAS };

/**
 * The canvas colour is repeated inline because the browser paints the document
 * background before the stylesheet is parsed. It must stay in step with `--canvas`.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`} style={{ backgroundColor: CANVAS, colorScheme: "light" }}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
