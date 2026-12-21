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
    "Suggest artwork for Creative Waco’s Public Art Map. Include a photo, location, and your email so we can follow up.",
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
              Tell us about a piece that belongs on the map. A photo, where it
              is, the artist and year if you know them, and your email so we
              can follow up are the most helpful.
            </p>
            <p className={styles.introBody}>
              Creative Waco staff review each submission. Approved art appears
              on the map.
            </p>
          </div>
          <AirtableSubmitEmbed />
        </div>
      </main>
    </div>
  );
}
