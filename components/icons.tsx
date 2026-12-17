export function PlaneIcon() {
  return (
    <svg className="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" />
    </svg>
  );
}

export function BedIcon() {
  return (
    <svg className="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9a4 4 0 0 0-4-4z" />
    </svg>
  );
}

export function TicketIcon() {
  return (
    <svg className="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22 10V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v4a2 2 0 0 1 0 4v4a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4zm-9 7.5h-2v-2h2v2zm0-4.5h-2v-2h2v2zm0-4.5h-2v-2h2v2z" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg className="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
    </svg>
  );
}

export function SpotIcon({ name }: { name: string }) {
  const key = name.toLowerCase();
  if (key.includes("lodg") || key.includes("hotel") || key.includes("stay") || key.includes("room") || key.includes("alojam") || key.includes("hosped") || key.includes("hospeda") || key.includes("habitaci")) return <BedIcon />;
  if (key.includes("ticket") || key.includes("pass") || key.includes("badge") || key.includes("entrada") || key.includes("boleto") || key.includes("pase") || key.includes("acreditaci")) return <TicketIcon />;
  return <PlaneIcon />;
}
