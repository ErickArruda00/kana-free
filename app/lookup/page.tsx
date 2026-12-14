import { Suspense } from "react";
import Lookup from "@/components/lookup";

export default function LookupPage() {
  return (
    <div className="shell">
      <main className="stage lookup-stage">
        <Suspense fallback={null}>
          <Lookup />
        </Suspense>
      </main>
    </div>
  );
}
