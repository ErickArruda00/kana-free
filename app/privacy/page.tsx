import InfoPage from "@/components/info-page";

export default function PrivacyPage() {
  return (
    <InfoPage title="Privacy policy">
      <p>
        Kana Free is designed to stay light on personal data. Practice progress
        in a session lives in your browser for that session and is not uploaded
        as a user profile.
      </p>
      <p>
        Dictionary and practice features may send search or quiz requests to the
        app server so results can be loaded. Those requests are used to operate
        the service, not to build advertising profiles.
      </p>
      <p>
        If you open external links (for example GitHub), their own privacy
        policies apply.
      </p>
      <p>Last updated: 2026.</p>
    </InfoPage>
  );
}
