export default function AdminCatalogueLoading() {
  return (
    <div className="admin-skeleton" aria-busy="true" aria-label="Loading catalogue workspace">
      <div className="desk-head">
        <div style={{ flex: 1, maxWidth: 420 }}>
          <div className="skel skel-title" />
          <div className="skel skel-sub" />
        </div>
        <div className="row">
          <div className="skel skel-btn" />
          <div className="skel skel-btn" />
        </div>
      </div>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="stat">
            <div className="skel skel-label" />
            <div className="skel skel-num" />
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div className="row" style={{ gap: 8, marginBottom: 16 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skel skel-btn" style={{ width: 112 }} />
          ))}
        </div>
        <div className="stack" style={{ gap: 10 }}>
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="skel skel-row" />
          ))}
        </div>
      </div>
    </div>
  );
}
