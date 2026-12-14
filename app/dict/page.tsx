import { Suspense } from "react";
import Lookup from "@/components/lookup";
import SiteFooter from "@/components/site-footer";

export default function DictPage() {
  return (
    <div className="shell">
      <main className="stage lookup-stage">
        <Suspense fallback={null}>
          <Lookup />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
