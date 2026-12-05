"use client";
export function PrintButton() {
  return <button onClick={() => window.print()} className="btn btn-glass btn-sm">Print or save as PDF</button>;
}
