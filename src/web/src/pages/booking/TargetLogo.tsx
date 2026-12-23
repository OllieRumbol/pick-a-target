// The logo in design section 8: a target, from the outside in.
export function TargetLogo({ className }: { className: string }) {
    return (
        <svg className={className} viewBox="-31 -31 62 62" aria-hidden="true">
            <circle r="30" fill="#fff" stroke="#15171a" strokeWidth="1.5" />
            <circle r="24" fill="#15171a" />
            <circle r="18" fill="#1c9ad6" />
            <circle r="12" fill="#d62839" />
            <circle r="6" fill="#ffd400" />
        </svg>
    );
}
