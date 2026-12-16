const paths = {
  midi: <><circle cx="12" cy="12" r="9.5"/><path d="M10 21v-3h4v3"/><path strokeWidth="2.7" d="M6.5 12h.01M8 8h.01M12 6.5h.01M16 8h.01M17.5 12h.01"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1-1.5 2m0 3h.01"/></>,
  keyboard: <><rect x="1.5" y="5" width="21" height="14" rx="2"/><path d="M5 9h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M5 12h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M8 15.3h8"/></>,
  enter: <path d="M20 4v10H4m6-6-6 6 6 6" strokeWidth="2.5"/>,
  pulse: <path d="M1 12h5l3-9 5 18 3-9h6" strokeWidth="2.3"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  play: <path d="m6 4 13 8-13 8z" fill="currentColor"/>,
  pause: <path d="M8 5v14m8-14v14" strokeWidth="3.5"/>,
  clear: <path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7"/>,
  close: <path d="m5 5 14 14M19 5 5 19"/>,
  plug: <path d="m14 3-4 4m11 3-4 4M8 5l11 11m-2-2-4 4a5 5 0 0 1-7-7l4-4m-4 11-3 3"/>,
}

export function Icon({ name, size = 18 }: { name: keyof typeof paths, size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
    {paths[name]}
  </svg>
}
