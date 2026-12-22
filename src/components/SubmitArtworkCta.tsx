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
            Made something, or spotted something?
          </h2>
          <p className={styles.lead}>
            Submit your own work or a public art piece you&apos;ve found in
            Waco. Creative Waco staff review each submission, and approved art
            appears on the map.
          </p>
        </>
      ) : (
        <p className={styles.previewLead}>
          Made something, or spotted something?
        </p>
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
