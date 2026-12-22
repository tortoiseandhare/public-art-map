import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteBrandBar } from "@/components/SiteBrandBar";
import shellStyles from "@/app/art/art-detail-shell.module.css";
import { env } from "@/lib/env";
import { lookupSubmitFromArtwork } from "@/lib/submit-from";
import { AirtableSubmitEmbed } from "./AirtableSubmitEmbed";
import styles from "./submit.module.css";

export const metadata: Metadata = {
  title: "Submit public art",
  description:
    "Submit your own work or a public art piece you found in Waco. Include a photo, where it is, the artist and year if known, and your email. Creative Waco staff review each one.",
  alternates: { canonical: "/submit" },
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SubmitPage({ searchParams }: Props) {
  if (!env.submitPublicArtEnabled()) {
    redirect("/");
  }

  const sp = await searchParams;
  const fromArtwork = await lookupSubmitFromArtwork(sp.from);
  const backHref = fromArtwork ? `/art/${fromArtwork.slug}` : "/";
  const backLabel = fromArtwork
    ? `← Back to ${fromArtwork.title}`
    : "← Map";

  return (
    <div className={shellStyles.shell}>
      <div
        className={`${shellStyles.bg} ${shellStyles.bgFallback}`}
        aria-hidden
      />

      <SiteBrandBar titleAs="p" />

      <main className={shellStyles.panel}>
        <header className={shellStyles.backRow}>
          <Link
            href={backHref}
            className={`${shellStyles.backLink} ${styles.backLink}`}
            transitionTypes={["nav-back"]}
          >
            {backLabel}
          </Link>
        </header>

        <div className={`${shellStyles.panelInner} ${shellStyles.panelInnerIndex}`}>
          <div className={styles.intro}>
            <h1 className={styles.introTitle}>Submit public art</h1>
            <p className={styles.introBody}>
              You can submit your own work or a piece you&apos;ve found. A
              photo, where it is, the artist and year if known, and your email
              help most.
            </p>
            <p className={styles.introBody}>
              Creative Waco staff review each one. Approved art appears on the
              map.
            </p>
          </div>
          <AirtableSubmitEmbed />
        </div>
      </main>
    </div>
  );
}
