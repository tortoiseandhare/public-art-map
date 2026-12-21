import Link from "next/link";
import styles from "./SubmitArtworkCta.module.css";

type Props = {
  slug: string;
  /** Compact block for the map preview card. */
  variant?: "detail" | "preview";
};

export function SubmitArtworkCta({ slug, variant = "detail" }: Props) {
  const href = `/submit?from=${encodeURIComponent(slug)}`;

  return (
    <aside
      className={variant === "preview" ? styles.preview : styles.detail}
      aria-labelledby={variant === "preview" ? undefined : "submit-missing-art"}
    >
      {variant === "detail" ? (
        <>
          <h2 id="submit-missing-art" className={styles.heading}>
            Know a piece that&apos;s missing?
          </h2>
          <p className={styles.lead}>
            Share a photo and where it is. Creative Waco staff review each
            submission, and approved art appears on the map.
          </p>
        </>
      ) : (
        <p className={styles.previewLead}>Know a piece that&apos;s missing?</p>
      )}
      <Link
        href={href}
        className={styles.button}
        prefetch={false}
        transitionTypes={["nav-forward"]}
      >
        Submit public art
      </Link>
    </aside>
  );
}
