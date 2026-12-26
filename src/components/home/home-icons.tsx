export function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
      <path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MaterialGlyph({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none">
        <path d="M4 7.2c3.2-1.5 6.4-1.5 9.6 0v10.4c-3.2-1.5-6.4-1.5-9.6 0V7.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M13.6 7.2c2-1 4-1.3 6.4-.7v10.4c-2.4-.6-4.4-.3-6.4.7" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M7 9.4h3.4M7 12h3.4M16.4 9.7h1.2M16.4 12.3h1.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none">
      <path d="M6.2 8.4h11.6v9.4H6.2V8.4Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M8.4 8.4V5.8A3.6 3.6 0 0 1 12 2.2a3.6 3.6 0 0 1 3.6 3.6v2.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M9.2 12.2h5.6M9.2 15h3.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
