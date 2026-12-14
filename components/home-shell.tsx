"use client";

import { useState } from "react";
import HomeSearch from "@/components/home-search";
import Practice from "@/components/practice";
import SiteFooter from "@/components/site-footer";

export default function HomeShell() {
  const [inSession, setInSession] = useState(false);

  return (
    <div className="shell">
      {!inSession ? <HomeSearch /> : null}
      <main className="stage">
        <Practice onSessionChange={setInSession} />
      </main>
      {!inSession ? <SiteFooter /> : null}
    </div>
  );
}
