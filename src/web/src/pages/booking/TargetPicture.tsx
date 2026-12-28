// A small target over its two halves in day view. The line down the middle parts "a" from "b".
export function TargetPicture({ target }: { target: number }) {
    return (
        <svg viewBox="-31 -31 62 62" role="img" aria-label={`Target ${target}`}>
            {rings.map(({ radius, colour }) => (
                <circle
                    key={radius}
                    r={radius}
                    fill={colour}
                    stroke="#15171a"
                    strokeWidth="0.8"
                />
            ))}
            <path d="M0-31V31" stroke="var(--bg)" strokeWidth="5" />
        </svg>
    );
}

// From the outside in, in the colours of the logo (design section 8).
const rings = [
    { radius: 30, colour: "#fff" },
    { radius: 24, colour: "#15171a" },
    { radius: 18, colour: "#1c9ad6" },
    { radius: 12, colour: "#d62839" },
    { radius: 6, colour: "#ffd400" },
];
