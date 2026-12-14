import InfoPage from "@/components/info-page";

export default function CreditsPage() {
  return (
    <InfoPage title="Credits & licenses">
      <p>
        Kana Free stands on open linguistic resources and modern web tooling.
      </p>
      <ul>
        <li>
          <strong>JMDict, KANJIDIC2, KRADFILE, and RADKFILE</strong> — vocabulary
          and kanji data from{" "}
          <a
            href="https://github.com/scriptin/jmdict-simplified"
            target="_blank"
            rel="noopener noreferrer"
          >
            scriptin/jmdict-simplified
          </a>
          .
        </li>
        <li>
          <strong>Next.js, React, Prisma, PostgreSQL</strong> — application and
          data stack.
        </li>
      </ul>
      <p>
        Please respect the licenses of each upstream dataset when redistributing
        or building on this project.
      </p>
      <p>
        Site and practice experience by{" "}
        <a
          href="https://github.com/ErickArruda00"
          target="_blank"
          rel="noopener noreferrer"
        >
          Erick Arruda
        </a>
        .
      </p>
    </InfoPage>
  );
}
