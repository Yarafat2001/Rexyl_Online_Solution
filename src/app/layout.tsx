import type { Metadata, Viewport } from "next";
import { Barlow, Playfair_Display } from "next/font/google";
import { site } from "@/content/site";
import { BackToTop } from "@/components/site-chrome";
import { GlobalAssistant } from "@/components/global-assistant";
import "./globals.css";

const sans = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const serif = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-editorial",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Rexyl Textile Limited — Apparel Sourcing & Desk",
    template: "%s · Rexyl Textile Limited",
  },
  description:
    "Bangladesh-based apparel sourcing company coordinating knit, woven, denim and sweater programmes for international buyers with clear written communication.",
  applicationName: "Rexyl Textile Limited",
  openGraph: {
    title: "Rexyl Textile Limited — Apparel Sourcing from Bangladesh",
    description:
      "Communication-first apparel sourcing across knits, woven, denim, sweaters and imported materials, coordinated from Dhaka.",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#a43d35",
  width: "device-width",
  initialScale: 1,
};

const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: site.name,
  email: site.infoEmail,
  telephone: site.phone,
  address: {
    "@type": "PostalAddress",
    streetAddress: "Road-12, House-39, Floor-4th, Block-K, Baridhara, Gulshan",
    addressLocality: "Dhaka",
    postalCode: "1212",
    addressCountry: "BD",
  },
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        {children}
        <BackToTop />
        <GlobalAssistant />
      </body>
    </html>
  );
}
