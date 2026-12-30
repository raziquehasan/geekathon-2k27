import Image, { type StaticImageData } from "next/image";
import { UserRound } from "lucide-react";
import styles from "../(public)/home.module.css";

export type Organizer = {
  name: string;
  role?: string;
  photo?: StaticImageData;
};

export function OrganizerProfile({ organizer }: { organizer: Organizer }) {
  return (
    <article className={styles.organizerProfile}>
      {organizer.photo
        ? <Image src={organizer.photo} alt="" width={52} height={52} />
        : <span className={styles.organizerAvatar}><UserRound size={22} aria-hidden="true" /></span>}
      <div><h3>{organizer.name}</h3>{organizer.role && <p>{organizer.role}</p>}</div>
    </article>
  );
}
