import { Suspense } from "react";
import { RepoXRayApp } from "@/components/workspace/RepoXRayApp";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-7xl flex-1 items-center justify-center px-6 py-16 font-mono text-xs text-zinc-500">
          Loading Repo X-Ray workspace...
        </div>
      }
    >
      <RepoXRayApp />
    </Suspense>
  );
}
