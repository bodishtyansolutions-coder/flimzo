"use client";
export default function StudioError({ reset }: { reset: () => void }) {
  return (
    <div className="panel max-w-md p-6">
      <h1 className="text-lg font-semibold">This page did not load</h1>
      <p className="mt-1 text-soft">Your work is saved. Shots in production are not affected.</p>
      <button className="btn btn-main mt-4" onClick={reset}>Try again</button>
    </div>
  );
}
