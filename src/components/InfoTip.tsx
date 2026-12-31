import { Info } from "lucide-react";
import { useState } from "react";

export function InfoTip({
  text,
  light = false,
  align = "left",
}: {
  text: string;
  light?: boolean;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label="Mais informações"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full transition ${
          light
            ? "text-white/75 hover:bg-white/15 hover:text-white"
            : "text-[#5f726a] hover:bg-[#eef2f0] hover:text-[#143529]"
        }`}
      >
        <Info size={13} />
      </button>
      {open && (
        <span
          role="tooltip"
          className={`absolute top-6 z-40 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-[#d6e0dc] bg-white p-3 text-left text-xs font-normal leading-relaxed text-[#143529] shadow-lg ${
            align === "right" ? "right-0 sm:left-0 sm:right-auto" : "left-0"
          }`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
