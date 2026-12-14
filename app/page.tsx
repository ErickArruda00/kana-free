import HomeSearch from "@/components/home-search";
import Practice from "@/components/practice";

export default function Home() {
  return (
    <div className="shell">
      <HomeSearch />
      <main className="stage">
        <Practice />
      </main>
    </div>
  );
}
