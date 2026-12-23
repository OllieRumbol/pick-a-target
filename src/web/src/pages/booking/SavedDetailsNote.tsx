import styles from "./SavedDetailsNote.module.css";

export function SavedDetailsNote({ onForget }: { onForget: () => void }) {
    return (
        <p className={styles.note}>
            Your details are saved on this device only.{" "}
            <button type="button" onClick={onForget}>
                Forget me
            </button>
        </p>
    );
}
