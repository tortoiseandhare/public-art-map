import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteBrandBar } from "@/components/SiteBrandBar";
import shellStyles from "@/app/art/art-detail-shell.module.css";
import { env } from "@/lib/env";
import { lookupSubmitFromArtwork } from "@/lib/submit-from";
import styles from "../submit.module.css";
import { SubmitThanksFrameBreakout } from "./SubmitThanksFrameBreakout";

export const metadata: Metadata = {
  title: "Thanks for your submission",
  description: "Creative Waco received your public art submission.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/submit/thanks" },
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SubmitThanksPage({ searchParams }: Props) {
  if (!env.submitPublicArtEnabled()) {
    redirect("/");
  }

  const sp = await searchParams;
  const fromArtwork = await lookupSubmitFromArtwork(sp.from);
  const submitAgainHref = fromArtwork
    ? `/submit?from=${encodeURIComponent(fromArtwork.slug)}`
    : "/submit";

  return (
    <div className={shellStyles.shell}>
      <SubmitThanksFrameBreakout />
      <div
        className={`${shellStyles.bg} ${shellStyles.bgFallback}`}
        aria-hidden
      />

      <SiteBrandBar titleAs="p" />

      <main className={shellStyles.panel}>
        <header className={shellStyles.backRow}>
          <Link
            href={fromArtwork ? `/art/${fromArtwork.slug}` : "/"}
            className={`${shellStyles.backLink} ${styles.backLink}`}
            transitionTypes={["nav-back"]}
          >
            {fromArtwork
              ? `← Back to ${fromArtwork.title}`
              : "← Map"}
          </Link>
        </header>

        <div className={`${shellStyles.panelInner} ${shellStyles.panelInnerIndex}`}>
          <div className={styles.thanks}>
            <h1 className={styles.introTitle}>Thanks, we got your submission</h1>
            <p className={styles.introBody}>
              Creative Waco staff review each submission. If it&apos;s approved,
              it will show on the map.
            </p>
            <div className={styles.thanksActions}>
              <Link href="/" className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}>
                Back to the map
              </Link>
              <Link href={submitAgainHref} className={styles.actionBtn}>
                Submit another
              </Link>
            </div>
            {fromArtwork ? (
              <p className={styles.thanksBackArt}>
                <Link
                  href={`/art/${fromArtwork.slug}`}
                  className={styles.thanksArtLink}
                >
                  Back to {fromArtwork.title}
                </Link>
              </p>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
