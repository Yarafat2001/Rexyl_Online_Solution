import { SiteHeader, SiteFooter } from "@/components/site-chrome";

export default function CatalogueLoading() {
  return (
    <div className="public-home pub-catalogue-shell" aria-busy="true" aria-label="Loading product catalogue">
      <SiteHeader />
      <main id="main">
        <section className="pub-hero">
          <div className="container">
            <div className="skel skel-label" style={{ width: 160, marginBottom: 14 }} />
            <div className="skel skel-title" style={{ width: 320, marginBottom: 12 }} />
            <div className="skel skel-sub" style={{ width: "62%", maxWidth: 620 }} />
          </div>
        </section>
        <section className="container" style={{ paddingBlock: 32 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: 20 }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="card" style={{ padding: 14 }}>
                <div className="skel" style={{ aspectRatio: "4 / 5", width: "100%", borderRadius: 8, marginBottom: 12 }} />
                <div className="skel skel-label" style={{ width: "44%", marginBottom: 8 }} />
                <div className="skel skel-sub" style={{ width: "80%" }} />
              </div>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
