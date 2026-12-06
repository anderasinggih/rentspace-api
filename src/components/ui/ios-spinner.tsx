interface IosSpinnerProps {
  size?: "sm" | "md" | "lg";
  label?: string;
}

const SIZE_CLASS: Record<"sm" | "md" | "lg", string> = {
  sm: "rp-ios-spinner-sm",
  md: "rp-ios-spinner-md",
  lg: "rp-ios-spinner-lg",
};

const SPOKES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export function IosSpinner({
  size = "md",
  label = "Memuat",
}: IosSpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={`rp-ios-spinner ${SIZE_CLASS[size]}`}
    >
      {SPOKES.map((index) => (
        <span key={index} className="rp-ios-spinner-blade" />
      ))}
    </span>
  );
}
