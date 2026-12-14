import InfoPage from "@/components/info-page";

export default function AboutPage() {
  return (
    <InfoPage title="About the project">
      <p>
        Kana Free is an independent learning app for Japanese: practice kana,
        explore kanji, and look up vocabulary — freely, at your own pace.
      </p>
      <p>
        It is built and maintained by{" "}
        <a
          href="https://github.com/ErickArruda00"
          target="_blank"
          rel="noopener noreferrer"
        >
          Erick Arruda
        </a>
        , as a personal project made for the love of language learning.
      </p>
      <p>
        There is no account wall and no paywall for the core practice
        experience. Feedback and ideas are welcome on GitHub.
      </p>
    </InfoPage>
  );
}
