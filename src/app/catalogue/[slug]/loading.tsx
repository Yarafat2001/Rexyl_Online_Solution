import { SiteHeader, SiteFooter } from "@/components/site-chrome";

export default function ProductDetailLoading() {
  return (
    <div className="public-home pub-catalogue-shell" aria-busy="true" aria-label="Loading product specification">
      <SiteHeader />
      <main id="main" className="container" style={{ paddingBlock: 36 }}>
        <div className="skel skel-label" style={{ width: 220, marginBottom: 20 }} />
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 0.9fr)", gap: 36 }}>
          <div className="skel" style={{ aspectRatio: "4 / 5", width: "100%", borderRadius: 10 }} />
          <div className="stack" style={{ gap: 14 }}>
            <div className="skel skel-label" style={{ width: 140 }} />
            <div className="skel skel-title" style={{ width: "82%" }} />
            <div className="skel skel-sub" style={{ width: "55%" }} />
            <div className="skel" style={{ height: 110, width: "100%", borderRadius: 8, marginTop: 12 }} />
            <div className="skel" style={{ height: 160, width: "100%", borderRadius: 8 }} />
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
