"use client";
export default function PrintButton() {
  return <button className="btn noprint" onClick={() => window.print()}>Print / Save as PDF</button>;
}
