import type { Metadata, Viewport } from "next";
import { Barlow, Playfair_Display } from "next/font/google";
import { site } from "@/content/site";
import { BackToTop } from "@/components/site-chrome";
import { GlobalAssistant } from "@/components/global-assistant";
import { JsonLd } from "@/components/json-ld";
import {
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_ALT,
  SITE_DESCRIPTION,
  absoluteUrl,
  getSiteUrl,
  organizationSchema,
  websiteSchema,
} from "@/lib/seo";
import "./globals.css";

const sans = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const serif = Playfair_Display({
  subsets: ["latin"],
  weight: ["500"],
  style: ["italic"],
  variable: "--font-editorial",
  display: "swap",
  preload: false,
});

const defaultTitle = "Rexyl Textile Limited — Apparel Sourcing & Desk";
const defaultOgTitle = "Rexyl Textile Limited — Apparel Sourcing from Bangladesh";
const defaultOgDescription =
  "Communication-first apparel sourcing across knits, woven, denim, sweaters and imported materials, coordinated from Dhaka.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: defaultTitle,
    template: "%s · Rexyl Textile Limited",
  },
  description: SITE_DESCRIPTION,
  applicationName: site.name,
  authors: [{ name: site.name, url: getSiteUrl() }],
  creator: site.name,
  publisher: site.name,
  openGraph: {
    title: defaultOgTitle,
    description: defaultOgDescription,
    type: "website",
    locale: "en_US",
    url: absoluteUrl("/"),
    siteName: site.name,
    images: [{ url: absoluteUrl(DEFAULT_OG_IMAGE), alt: DEFAULT_OG_IMAGE_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    title: defaultOgTitle,
    description: defaultOgDescription,
    images: [absoluteUrl(DEFAULT_OG_IMAGE)],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#a43d35",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable}`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body>
        <JsonLd data={[organizationSchema(), websiteSchema()]} />
        {children}
        <BackToTop />
        <GlobalAssistant />
      </body>
    </html>
  );
}
