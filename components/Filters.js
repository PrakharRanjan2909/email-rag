import styles from "./Filters.module.css";

export default function Filters({ value, onChange, onApply }) {
  return (
    <div className={styles.box}>
      <div className={styles.row}>
        <div className={styles.checks}>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={value.attachments}
              onChange={(e) =>
                onChange({ ...value, attachments: e.target.checked })
              }
            />
            Has attachments
          </label>

          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={value.forwarded}
              onChange={(e) =>
                onChange({ ...value, forwarded: e.target.checked })
              }
            />
            Forwarded
          </label>
        </div>

        <div className={styles.date}>
          <input
            type="date"
            value={value.from || ""}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className={styles.input}
          />
          <input
            type="date"
            value={value.to || ""}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className={styles.input}
          />
        </div>
      </div>

      <button onClick={onApply} className={styles.apply}>
        Apply Filters
      </button>
    </div>
  );
}
