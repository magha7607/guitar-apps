import { memo, useId } from "react";
import type { Recipe } from "./lib/types";

type Family = "daal" | "curry" | "potato" | "keema" | "paneer" | "burger" | "pasta" | "taco" | "egg" | "soup" | "rice" | "stir" | "pie" | "salad" | "fish";

export function dishFamily(recipe: Recipe): Family {
  const id = recipe.id;
  if (recipe.protein === "burger" || id.includes("burger")) return "burger";
  if (id.includes("shepherds")) return "pie";
  if (id.includes("salmon") || id.includes("cod")) return "fish";
  if (id.includes("biryani") || id.includes("fried-rice") || id.includes("khichdi")) return "rice";
  if (id.includes("pasta") || id.includes("bolognese") || id.includes("fagioli") || id.includes("meatball")) return "pasta";
  if (id.includes("tortilla") || id.includes("taco") || id.includes("burrito") || id.includes("rancheros")) return "taco";
  if (recipe.protein === "eggs" || id.includes("shakshuka") || id.includes("anda")) return "egg";
  if (id.includes("soup") || id.includes("chili") || id.includes("fakes") || id.includes("haleem")) return "soup";
  if (recipe.protein === "paneer" || id.includes("paneer")) return "paneer";
  if (recipe.protein === "mince" || id.includes("keema")) return "keema";
  if (id.includes("aloo") || id.includes("gobi") || id.includes("sabzi") || id.includes("bhindi")) return "potato";
  if (id.includes("stirfry") || id.includes("hotpot")) return "stir";
  if (id.includes("rice-bowl")) return "rice";
  if (id.includes("tikka-masala") || id.includes("karahi")) return "curry";
  if (id.includes("shawarma-plate")) return "salad";
  if (id.includes("salad") || id.includes("bowl") || id.includes("cucumber")) return "salad";
  if (recipe.protein === "tofu" || id.includes("stir") || id.includes("mapo") || id.includes("hotpot")) return "stir";
  if (recipe.protein === "lentils" || id.includes("daal") || id.includes("dal") || id.includes("mujaddara")) return "daal";
  return "curry";
}

const TONE: Record<Family, { bg: string; sauce: string; accent: string; plate: string }> = {
  daal: { bg: "#F3D7A1", sauce: "#D4892A", accent: "#7A3E16", plate: "#FFF8EC" },
  curry: { bg: "#F0C9A0", sauce: "#C4512C", accent: "#6E2A18", plate: "#FFF6EC" },
  potato: { bg: "#E7D3A4", sauce: "#C9842A", accent: "#5C6B32", plate: "#FFF8EC" },
  keema: { bg: "#E8C4A8", sauce: "#8C3A24", accent: "#3E2418", plate: "#FFF4EA" },
  paneer: { bg: "#DCE8C8", sauce: "#3F7A45", accent: "#F4EFE2", plate: "#F7FBF2" },
  burger: { bg: "#F0D2A8", sauce: "#C46A32", accent: "#3F6B3A", plate: "#FFF6EA" },
  pasta: { bg: "#F3D7B0", sauce: "#C44536", accent: "#E8C56A", plate: "#FFF8F0" },
  taco: { bg: "#F2D48A", sauce: "#D4572A", accent: "#2F6B4F", plate: "#FFF8E8" },
  egg: { bg: "#F6E2B8", sauce: "#D4653A", accent: "#F4C84A", plate: "#FFF9EE" },
  soup: { bg: "#E7D7B4", sauce: "#B86A3A", accent: "#6B8F4E", plate: "#FFF8EC" },
  rice: { bg: "#F0E0B8", sauce: "#D4A24A", accent: "#C4512C", plate: "#FFF9F0" },
  stir: { bg: "#D9E4C8", sauce: "#C46A32", accent: "#2F4A3C", plate: "#F7FBF2" },
  pie: { bg: "#E8D2B0", sauce: "#C9A06A", accent: "#8C3A24", plate: "#FFF6EA" },
  fish: { bg: "#CFE0DC", sauce: "#E8835A", accent: "#2F5D62", plate: "#F6FBF9" },
  salad: { bg: "#DCE8C4", sauce: "#E8C56A", accent: "#C44536", plate: "#F8FBF2" },
};

/** Decorative: the dish name is always written next to it. */
export const DishArt = memo(function DishArt({ recipe, className = "" }: { recipe: Recipe; className?: string }) {
  const family = dishFamily(recipe);
  const tone = TONE[family];
  const gradient = `bg-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg className={`dish-svg ${className}`.trim()} viewBox="0 0 320 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={tone.bg} />
          <stop offset="1" stopColor={tone.plate} />
        </linearGradient>
      </defs>
      <rect width="320" height="220" fill={`url(#${gradient})`} />
      <ellipse cx="160" cy="168" rx="108" ry="22" fill={tone.accent} opacity="0.12" />
      {family === "daal" && <Daal tone={tone} />}
      {family === "curry" && <Curry tone={tone} />}
      {family === "potato" && <Potato tone={tone} />}
      {family === "keema" && <Keema tone={tone} />}
      {family === "paneer" && <Paneer tone={tone} />}
      {family === "burger" && <Burger tone={tone} />}
      {family === "pasta" && <Pasta tone={tone} />}
      {family === "taco" && <Taco tone={tone} />}
      {family === "egg" && <Egg tone={tone} />}
      {family === "soup" && <Soup tone={tone} />}
      {family === "rice" && <Rice tone={tone} />}
      {family === "stir" && <Stir tone={tone} />}
      {family === "pie" && <Pie tone={tone} />}
      {family === "salad" && <Salad tone={tone} />}
      {family === "fish" && <Fish tone={tone} />}
    </svg>
  );
});

function Fish({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="132" rx="100" ry="54" fill={tone.plate} />
      <path d="M104 128c10-26 70-30 104-12 10 6 10 22 0 28-34 16-94 12-104-16z" fill={tone.sauce} />
      <path d="M132 112c8 10 8 22 0 32M154 108c8 12 8 26 0 38M176 110c8 10 8 22 0 34" fill="none" stroke="#FBD3BC" strokeWidth="4" strokeLinecap="round" />
      <circle cx="222" cy="150" r="15" fill="#F4D35E" />
      <circle cx="222" cy="150" r="10" fill="#FBEFA8" />
      <path d="M100 152c10-8 22-8 30 0" fill="none" stroke="#4F8A4B" strokeWidth="6" strokeLinecap="round" />
    </g>
  );
}

type Tone = { bg: string; sauce: string; accent: string; plate: string };

function Daal({ tone }: { tone: Tone }) {
  return (
    <g>
      <path d="M78 86h164c0 62-28 86-82 86S78 148 78 86z" fill={tone.plate} />
      <path d="M96 96h128c0 46-22 64-64 64s-64-18-64-64z" fill={tone.sauce} />
      <ellipse cx="160" cy="108" rx="48" ry="16" fill="#E8A84A" />
      <circle cx="138" cy="112" r="4" fill={tone.accent} />
      <circle cx="168" cy="118" r="3.5" fill="#7A3E16" />
      <path d="M214 78c12 2 16 14 8 20" fill="none" stroke="#3F6B3A" strokeWidth="4" strokeLinecap="round" />
      <circle cx="224" cy="90" r="5" fill="#3F6B3A" />
    </g>
  );
}

function Curry({ tone }: { tone: Tone }) {
  return (
    <g>
      <path d="M62 118c8 52 188 52 196 0l-10-28H72z" fill="#3A2A22" />
      <ellipse cx="160" cy="96" rx="98" ry="28" fill="#4A3428" />
      <ellipse cx="160" cy="94" rx="82" ry="20" fill={tone.sauce} />
      <circle cx="128" cy="92" r="8" fill="#E8C56A" />
      <circle cx="154" cy="98" r="7" fill="#F0D7A0" />
      <circle cx="180" cy="90" r="7" fill="#C9842A" />
      <circle cx="168" cy="100" r="5" fill="#F6E2B0" />
      <path d="M248 78c18-8 28 8 18 22" fill="none" stroke="#3A2A22" strokeWidth="8" strokeLinecap="round" />
    </g>
  );
}

function Potato({ tone }: { tone: Tone }) {
  return (
    <g>
      <rect x="58" y="78" width="204" height="92" rx="28" fill={tone.plate} />
      <rect x="86" y="96" width="42" height="34" rx="10" fill="#E0B15A" />
      <rect x="138" y="108" width="38" height="30" rx="9" fill="#D4923A" />
      <circle cx="204" cy="118" r="18" fill="#F4F0E4" />
      <circle cx="204" cy="118" r="10" fill="#E7E0C8" />
      <path d="M92 148c24 10 90 12 130-2" fill="none" stroke={tone.sauce} strokeWidth="6" strokeLinecap="round" />
    </g>
  );
}

function Keema({ tone }: { tone: Tone }) {
  return (
    <g>
      <rect x="48" y="78" width="224" height="92" rx="18" fill="#2A211C" />
      <rect x="62" y="90" width="196" height="68" rx="12" fill={tone.sauce} />
      <circle cx="96" cy="112" r="8" fill="#5C2A1C" />
      <circle cx="124" cy="128" r="7" fill="#6E3422" />
      <circle cx="154" cy="108" r="9" fill="#4A2418" />
      <circle cx="186" cy="126" r="6" fill="#7A3E28" />
      <circle cx="214" cy="110" r="8" fill="#5C2A1C" />
      <circle cx="140" cy="140" r="5" fill="#3F6B3A" />
      <circle cx="176" cy="142" r="4" fill="#C9842A" />
      <rect x="268" y="112" width="28" height="10" rx="4" fill="#2A211C" />
    </g>
  );
}

function Paneer({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="130" rx="98" ry="56" fill={tone.plate} />
      <ellipse cx="160" cy="124" rx="78" ry="42" fill={tone.sauce} />
      <rect x="124" y="104" width="28" height="24" rx="5" fill="#F7F1E4" />
      <rect x="160" y="116" width="26" height="22" rx="5" fill="#FFF8EC" />
      <rect x="146" y="92" width="24" height="20" rx="5" fill="#F3EBDD" />
    </g>
  );
}

function Burger({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="168" rx="78" ry="14" fill={tone.accent} opacity="0.15" />
      <path d="M92 118c8-36 128-36 136 0" fill="#E0A24A" />
      <rect x="96" y="116" width="128" height="14" rx="6" fill="#3F6B3A" />
      <rect x="94" y="128" width="132" height="22" rx="8" fill="#6E3422" />
      <rect x="98" y="148" width="124" height="12" rx="5" fill="#C44536" />
      <path d="M92 160c10 18 126 18 136 0" fill="#D4923A" />
      <circle cx="128" cy="104" r="3" fill="#F6E2B0" />
      <circle cx="160" cy="98" r="3" fill="#F6E2B0" />
      <circle cx="190" cy="106" r="3" fill="#F6E2B0" />
    </g>
  );
}

function Pasta({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="132" rx="100" ry="54" fill={tone.plate} />
      <path d="M96 128c20-28 40 18 62-8s36 22 66-6" fill="none" stroke="#E8C56A" strokeWidth="8" strokeLinecap="round" />
      <path d="M104 146c24-18 40 14 64-6s34 16 52-4" fill="none" stroke="#F0D7A0" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="160" cy="118" rx="46" ry="16" fill={tone.sauce} opacity="0.9" />
      <circle cx="148" cy="116" r="5" fill="#7A2E2A" />
      <circle cx="172" cy="120" r="4" fill="#3F6B3A" />
    </g>
  );
}

function Taco({ tone }: { tone: Tone }) {
  return (
    <g>
      <path d="M78 150c10-70 154-70 164 0" fill="#E8C56A" />
      <path d="M96 148c8-46 120-46 128 0" fill="#F6E2B0" />
      <ellipse cx="160" cy="132" rx="48" ry="16" fill={tone.sauce} />
      <circle cx="140" cy="128" r="6" fill="#3F6B3A" />
      <circle cx="168" cy="134" r="5" fill="#C44536" />
      <circle cx="186" cy="126" r="4" fill="#F4EFE2" />
    </g>
  );
}

function Egg({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="132" rx="100" ry="54" fill="#3A2A22" />
      <ellipse cx="160" cy="126" rx="86" ry="44" fill={tone.sauce} />
      <ellipse cx="132" cy="122" rx="22" ry="16" fill="#FFF8EC" />
      <circle cx="132" cy="122" r="8" fill={tone.accent} />
      <ellipse cx="184" cy="128" rx="22" ry="16" fill="#FFF8EC" />
      <circle cx="184" cy="128" r="8" fill="#E8B43A" />
    </g>
  );
}

function Soup({ tone }: { tone: Tone }) {
  return (
    <g>
      <path d="M78 108h164l-14 62H92z" fill={tone.plate} />
      <ellipse cx="160" cy="108" rx="82" ry="22" fill={tone.sauce} />
      <ellipse cx="160" cy="106" rx="64" ry="14" fill="#E0A24A" />
      <circle cx="140" cy="104" r="5" fill="#6B8F4E" />
      <circle cx="172" cy="108" r="4" fill="#C4512C" />
      <path d="M148 78c0-12 8-18 8-28" fill="none" stroke="#fff" strokeWidth="3" opacity="0.55" />
      <path d="M168 76c0-10 7-16 7-24" fill="none" stroke="#fff" strokeWidth="3" opacity="0.4" />
    </g>
  );
}

function Rice({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="136" rx="102" ry="52" fill={tone.plate} />
      <ellipse cx="160" cy="128" rx="84" ry="40" fill="#F6E7C4" />
      <circle cx="128" cy="122" r="5" fill={tone.accent} />
      <circle cx="156" cy="134" r="4" fill="#3F6B3A" />
      <circle cx="184" cy="120" r="5" fill="#E0A24A" />
      <circle cx="170" cy="112" r="3" fill="#C9842A" />
      <path d="M118 140c28 12 70 10 96-4" fill="none" stroke="#E8C56A" strokeWidth="3" />
    </g>
  );
}

function Stir({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="138" rx="108" ry="48" fill="#2C3330" />
      <ellipse cx="160" cy="128" rx="92" ry="38" fill="#3E4A42" />
      <rect x="118" y="108" width="26" height="22" rx="4" fill="#F4EFE2" />
      <rect x="156" y="118" width="24" height="20" rx="4" fill="#FFF8EC" />
      <path d="M196 112c16 4 22 16 10 24" fill="none" stroke="#7CB342" strokeWidth="6" strokeLinecap="round" />
      <circle cx="140" cy="136" r="6" fill={tone.sauce} />
    </g>
  );
}

function Pie({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="150" rx="96" ry="28" fill="#C9A06A" />
      <path d="M70 132c20-48 160-48 180 0" fill={tone.sauce} />
      <path d="M86 128c18-28 130-28 148 0" fill="#E8CFA0" />
      <path d="M110 118h100" stroke="#C9A06A" strokeWidth="3" />
      <path d="M124 108h72" stroke="#C9A06A" strokeWidth="3" />
    </g>
  );
}

function Salad({ tone }: { tone: Tone }) {
  return (
    <g>
      <ellipse cx="160" cy="132" rx="100" ry="54" fill={tone.plate} />
      <circle cx="124" cy="124" r="16" fill="#7CB342" />
      <circle cx="156" cy="136" r="14" fill="#8BC34A" />
      <circle cx="188" cy="120" r="15" fill="#689F38" />
      <circle cx="148" cy="112" r="8" fill={tone.accent} />
      <circle cx="176" cy="128" r="7" fill="#F4EFE2" />
      <circle cx="200" cy="138" r="6" fill={tone.sauce} />
    </g>
  );
}
