import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Rexyl Sourcing Desk — communication-first textile sourcing",
    template: "%s · Rexyl Sourcing Desk",
  },
  description:
    "Rexyl turns an international buyer's first message into a structured, versioned sourcing brief and carries it through a defined process with named ownership and response-time commitments.",
  applicationName: "Rexyl Sourcing Desk",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0f5132",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
