import styles from "./publicUpdates.module.css";

const formatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export function PublishedDate({ value }: { value?: string }) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return <span className={styles.date}>Updated <time dateTime={value}>{formatter.format(date)}</time></span>;
}
