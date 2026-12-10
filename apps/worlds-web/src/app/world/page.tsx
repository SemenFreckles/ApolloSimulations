"use client";

import dynamic from "next/dynamic";

const Game = dynamic(() => import("@/components/Game"), { ssr: false, loading: () => <p className="p-8 text-dim">Loading Rome…</p> });

export default function WorldPage() {
  return <Game />;
}
