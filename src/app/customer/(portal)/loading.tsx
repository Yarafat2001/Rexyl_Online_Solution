export default function CustomerPortalLoading() {
  return (
    <div className="admin-skeleton" aria-busy="true" aria-label="Loading customer portal">
      <div className="desk-head">
        <div style={{ flex: 1, maxWidth: 420 }}>
          <div className="skel skel-title" />
          <div className="skel skel-sub" />
        </div>
      </div>
      <div className="cp-kpi-grid">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="cp-kpi-card">
            <div className="skel skel-label" />
            <div className="skel skel-sub" style={{ width: "70%" }} />
          </div>
        ))}
      </div>
      <div className="desk-grid">
        <div className="card" style={{ padding: 20 }}>
          <div className="skel skel-sub" style={{ width: "35%", marginBottom: 16 }} />
          <div className="stack" style={{ gap: 10 }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skel skel-row" />
            ))}
          </div>
        </div>
        <div className="card" style={{ padding: 20 }}>
          <div className="skel skel-sub" style={{ width: "45%", marginBottom: 16 }} />
          <div className="skel" style={{ height: 140, width: "100%", borderRadius: 8 }} />
        </div>
      </div>
    </div>
  );
}
