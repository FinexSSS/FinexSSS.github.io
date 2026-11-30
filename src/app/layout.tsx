import type { Metadata, Viewport } from "next";
import { Fraunces, Hind_Siliguri, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"] });
const bangla = Hind_Siliguri({ variable: "--font-bangla-face", subsets: ["bengali"], weight: ["400", "600"] });

const description =
  "Shahariar Akram, Computer Science student at BRAC University, Dhaka: systems tools in Rust, language tools for Bangla, and web apps.";

export const metadata: Metadata = {
  metadataBase: new URL("https://finexsss.github.io"),
  title: { default: "Shahariar Akram", template: "%s · Shahariar Akram" },
  description,
  openGraph: {
    title: "Shahariar Akram",
    description,
    url: "/",
    type: "website",
    images: [{ url: "/street-og.jpg", width: 1200, height: 630, alt: "A rickshaw on a Dhaka street at night, lit shop signs on each side" }],
  },
};

export const viewport: Viewport = { themeColor: "#060a15" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable} ${mono.variable} ${bangla.variable} antialiased`}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
