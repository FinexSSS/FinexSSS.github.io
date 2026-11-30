import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans_Bengali } from "next/font/google";
import "./globals.css";

const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });
const bangla = Noto_Sans_Bengali({ variable: "--font-bangla-face", subsets: ["bengali"], weight: ["400", "600"] });

const description =
  "Shahariar Akram, Computer Science at BRAC University, Dhaka: systems tools in Rust, language tools for Bangla, and web apps.";

export const metadata: Metadata = {
  metadataBase: new URL("https://finexsss.github.io"),
  title: { default: "Shahariar Akram", template: "%s · Shahariar Akram" },
  description,
  openGraph: { title: "Shahariar Akram", description, url: "/", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${bangla.variable} antialiased`}>
      <body className="min-h-screen font-sans text-[16px] leading-relaxed">{children}</body>
    </html>
  );
}
