import Link from "next/link";

const learnLinks = [
  { href: "/", label: "Exercises" },
  { href: "/dict", label: "Dictionary" },
] as const;

const aboutLinks = [
  { href: "/about", label: "About the project" },
  {
    href: "https://github.com/ErickArruda00/kana-free",
    label: "GitHub",
    external: true,
  },
] as const;

const legalLinks = [
  { href: "/privacy", label: "Privacy policy" },
  { href: "/terms", label: "Terms of use" },
  { href: "/credits", label: "Credits & licenses" },
] as const;

function FooterLink({
  href,
  label,
  external,
}: {
  href: string;
  label: string;
  external?: boolean;
}) {
  if (external) {
    return (
      <a
        className="site-footer-link"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {label}
      </a>
    );
  }
  return (
    <Link className="site-footer-link" href={href}>
      {label}
    </Link>
  );
}

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-grid">
        <div className="site-footer-brand">
          <p className="site-footer-logo">
            <span className="site-footer-kana" aria-hidden="true">
              あ
            </span>{" "}
            Kana Free
          </p>
          <p className="site-footer-tagline">
            Learn Japanese at your own pace. Free and accessible for everyone.
          </p>
        </div>

        <div className="site-footer-col">
          <p className="site-footer-heading">Learn</p>
          <ul className="site-footer-list">
            {learnLinks.map((link) => (
              <li key={link.label}>
                <FooterLink href={link.href} label={link.label} />
              </li>
            ))}
          </ul>
        </div>

        <div className="site-footer-col">
          <p className="site-footer-heading">About</p>
          <ul className="site-footer-list">
            {aboutLinks.map((link) => (
              <li key={link.label}>
                <FooterLink
                  href={link.href}
                  label={link.label}
                  external={"external" in link ? link.external : false}
                />
              </li>
            ))}
          </ul>
        </div>

        <div className="site-footer-col">
          <p className="site-footer-heading">Legal</p>
          <ul className="site-footer-list">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <FooterLink href={link.href} label={link.label} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="site-footer-copy">
        © {new Date().getFullYear()} Kana Free. A free project. Made with care
        for learning.
      </p>
    </footer>
  );
}
