import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Playfair_Display } from "next/font/google";
import { site } from "@/content/site";
import { FloatingMovableChat } from "@/components/floating-chat";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const serif = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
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
  themeColor: "#d31826",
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
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        {children}
        <FloatingMovableChat />
      </body>
    </html>
  );
}
