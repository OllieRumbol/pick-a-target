import layout from "@/styles/layout.module.css";
import { TargetLogo } from "./TargetLogo";
import styles from "./TopBand.module.css";

export type View = "day" | "week";

type TopBandProps = {
    view: View;
    onViewChange: (view: View) => void;
};

const views: { id: View; label: string }[] = [
    { id: "day", label: "Day" },
    { id: "week", label: "Week" },
];

export function TopBand({ view, onViewChange }: TopBandProps) {
    return (
        <header className={styles.band}>
            <div className={`${layout.wrap} ${styles.row}`}>
                <div className={styles.brand}>
                    <TargetLogo className={styles.logo} />
                    <h1>Pick a Target</h1>
                </div>
                <div className={styles.views}>
                    {views.map(({ id, label }) => (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={id === view}
                            onClick={() => onViewChange(id)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>
        </header>
    );
}
