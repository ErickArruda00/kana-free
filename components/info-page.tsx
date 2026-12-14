import Link from "next/link";
import SiteFooter from "@/components/site-footer";

type InfoPageProps = {
  title: string;
  children: React.ReactNode;
};

export default function InfoPage({ title, children }: InfoPageProps) {
  return (
    <div className="shell">
      <main className="stage info-stage">
        <article className="info-page">
          <Link href="/" className="back">
            Back
          </Link>
          <h1 className="info-title">{title}</h1>
          <div className="info-body">{children}</div>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
