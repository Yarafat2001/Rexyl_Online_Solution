export default function AdminLoading() {
  return (
    <div className="admin-skeleton" aria-busy="true" aria-label="Loading admin workspace">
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

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="stat">
            <div className="skel skel-label" />
            <div className="skel skel-num" />
            <div className="skel skel-hint" />
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div className="skel skel-sub" style={{ width: "28%", marginBottom: 16 }} />
        <div className="stack" style={{ gap: 10 }}>
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="skel skel-row" />
          ))}
        </div>
      </div>
    </div>
  );
}
