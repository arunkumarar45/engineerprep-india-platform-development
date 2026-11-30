import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers";
import { siteConfig } from "@/lib/site-config";
import { OrganizationJsonLd, WebSiteJsonLd } from "@/components/seo/JsonLd";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  preload: true,
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-jb",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: siteConfig.themeColor,
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: "EngineerPrep India – VTU Notes, DSA & Placement Preparation",
    template: "%s | EngineerPrep India",
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  keywords: [
    "EngineerPrep",
    "EngineerPrep India",
    "Engineer Prep",
    "EngineerPrep India VTU",
    "VTU Notes PDF",
    "VTU Previous Year Question Papers",
    "VTU Syllabus PDF",
    "Engineering Placement Preparation",
    "DSA Questions for Interviews",
    "Java Interview Questions",
    "Fresher Jobs and Internships India",
    "Striver A2Z DSA sheet",
    "Love Babbar DSA sheet",
    "NeetCode 150",
    "developer roadmaps",
    "campus placement preparation",
    "mock tests",
  ],
  authors: [{ name: "EngineerPrep India" }],
  creator: "EngineerPrep India",
  publisher: "EngineerPrep India",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteConfig.url,
    siteName: siteConfig.name,
    title: "EngineerPrep India – VTU Notes, DSA & Placement Preparation",
    description: siteConfig.description,
    images: [
      {
        url: "/images/og-image.png",
        width: 1200,
        height: 630,
        alt: "EngineerPrep India — Learn. Practice. Prepare. Get Hired.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "EngineerPrep India – VTU Notes, DSA & Placement Preparation",
    description: siteConfig.description,
    images: ["/images/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/manifest.webmanifest",
  verification: {
    google: "ubUAEFhCEsFFsYea_gxd6kN6aKpFYrVVA2mQxcrYNQw",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <head>
        {/* DNS-prefetch & preconnect for external resources used in the app */}
        <link rel="preconnect" href="https://www.googletagmanager.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://drive.google.com" />
        <link rel="dns-prefetch" href="https://docs.google.com" />
        <link rel="dns-prefetch" href="https://i.ytimg.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen bg-surface font-sans text-ink-900 antialiased">
        <GoogleAnalytics />
        <OrganizationJsonLd />
        <WebSiteJsonLd />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
