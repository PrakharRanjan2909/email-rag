"use client";
import { signOut } from "next-auth/react";
import styles from "./Header.module.css";

export default function Header() {
  return (
    <header className={styles.head}>
      <h2 className={styles.title}>Dashboard</h2>
      <div className={styles.right}>
        <button onClick={() => signOut()} className={styles.signOut}>
          Sign out
        </button>
      </div>
    </header>
  );
}
