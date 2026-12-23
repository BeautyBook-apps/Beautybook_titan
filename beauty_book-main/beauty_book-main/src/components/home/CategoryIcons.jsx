import React from "react";

const IconSvg = ({ size = 46, className = "", strokeWidth = 2.5, children, ...props }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...props}
  >
    {children}
  </svg>
);

export const TousIcon = (props) => (
  <IconSvg {...props}>
    <g strokeWidth="3">
      <circle cx="14" cy="18" r="7" /><circle cx="14" cy="37" r="7" />
      <path d="M20 24 39 8M20 31 39 47" />
      <path d="M49 10h10v7H49zM51 17v18M57 17v18M48 35h13" />
      <path d="M72 16c7 0 12 3 16 9-4-2-8-3-16-3s-12 1-16 3c4-6 9-9 16-9Z" />
      <path d="M9 55h18l6 7-5 5v19H12V67l-5-5 2-7Z" />
      <path d="M54 55c0 8-7 11-7 17 0 7 6 12 13 12s13-5 13-12c0-6-7-9-7-17" />
      <path d="M82 53h10M84 53v25c0 5-9 5-9 0V53M79 58h9" />
      <path d="M45 77h14M48 77v13h8V77" />
    </g>
  </IconSvg>
);

export const CoiffureIcon = (props) => (
  <IconSvg {...props}>
    <circle cx="24" cy="27" r="10" /><circle cx="24" cy="73" r="10" />
    <path d="M31 34 78 82M31 66 78 18" />
    <path d="M63 32c8-5 14-9 20-16 5-6 10-1 8 5-5 15-13 25-26 34" />
    <path d="M62 68c8 5 14 9 20 16 5 6 10 1 8-5-5-15-13-25-26-34" />
    <path d="M58 42h17M57 47h14M58 52h12" strokeWidth="2" />
  </IconSvg>
);

export const PerruqueIcon = (props) => (
  <IconSvg {...props}>
    <path d="M25 51c-5-21 7-37 25-37s30 14 25 37c-2 9-6 17-5 27H30c1-10-3-18-5-27Z" />
    <path d="M39 22c-7 11-8 24-2 34M50 17c-2 14 2 28 8 38M61 23c7 10 7 22 2 33" />
    <path d="M38 78v10M62 78v10M35 88h30" />
    <path d="M30 51c-5 12-4 23 2 31M70 51c5 12 4 23-2 31" />
  </IconSvg>
);

export const TressesIcon = (props) => (
  <IconSvg {...props}>
    {[20, 42, 64].map((x) => (
      <g key={x}>
        <path d={`M${x} 12c-9 7-9 14 0 21s9 14 0 21-9 14 0 21`} />
        <path d={`M${x + 10} 12c-9 7-9 14 0 21s9 14 0 21-9 14 0 21`} />
        <path d={`M${x + 2} 20h8M${x} 34h10M${x + 2} 48h8M${x} 62h10`} strokeWidth="2" />
        <path d={`M${x - 1} 78h12v8H${x - 1}z`} />
      </g>
    ))}
  </IconSvg>
);

export const ExtensionsIcon = (props) => (
  <IconSvg {...props}>
    <rect x="22" y="13" width="56" height="13" rx="6" />
    <circle cx="34" cy="19.5" r="2" fill="currentColor" stroke="none" />
    <circle cx="66" cy="19.5" r="2" fill="currentColor" stroke="none" />
    <path d="M29 26c-2 16-5 35 1 61M43 26c-1 18 2 43 0 61M57 26c1 16-2 42 1 61M71 26c2 18 5 38-1 61" />
  </IconSvg>
);

export const MaquillageIcon = (props) => (
  <IconSvg {...props}>
    <path d="M17 51h20v35H17zM19 44h16v7H19zM21 25h12l4 19H17l4-19Z" />
    <path d="M58 15 84 78M51 22l13-7 4 8-13 7zM75 77l9 9" />
    <path d="M63 40 77 34" strokeWidth="2" />
  </IconSvg>
);

export const OnglesIcon = (props) => (
  <IconSvg {...props}>
    <rect x="19" y="48" width="34" height="38" rx="7" />
    <path d="M27 48V35h18v13M25 25h22v10H25z" />
    <path d="M62 23 82 82M57 25l11-4 4 9-11 4zM72 76l12 4" />
  </IconSvg>
);

export const PedicureIcon = (props) => (
  <IconSvg {...props}>
    <path d="M25 76c0-13 7-25 18-33l9-17c3-6 10-5 12 1l4 12c3 7 14 12 15 23 1 15-10 24-26 24H36c-7 0-11-4-11-10Z" />
    <circle cx="73" cy="35" r="4" fill="currentColor" stroke="none" />
    <circle cx="66" cy="28" r="3" fill="currentColor" stroke="none" />
    <circle cx="59" cy="24" r="2.5" fill="currentColor" stroke="none" />
    <path d="M29 56c-5 1-9-2-9-7 0-4 5-9 8-11 3 5 5 10 1 18Z" fill="currentColor" stroke="none" />
  </IconSvg>
);

export const SoinIcon = (props) => (
  <IconSvg {...props}>
    <path d="m22 28 14-14 16 16-14 14-16-16Z" />
    <path d="m36 14 13 13M25 41l-7 21 18-8" />
    <path d="M64 43h20v43H64zM67 36h14v7H67zM68 55h12" />
    <path d="M53 72c0 7-4 11-9 11s-9-4-9-11c0-5 9-18 9-18s9 13 9 18Z" />
  </IconSvg>
);

export const BarbeIcon = (props) => (
  <IconSvg {...props}>
    <path d="M12 39c7-8 16-9 25-1 4 4 8 4 13 0 9-8 18-7 25 1-2 12-13 15-25 8-12 7-23 4-25-8Z" fill="currentColor" stroke="none" />
    <path d="M23 51c3 20 13 34 27 34s24-14 27-34" />
    <path d="M62 16h26l-5 8H67zM65 30h20M63 40h22M61 50h24M59 60h26" />
  </IconSvg>
);

export const MassageIcon = (props) => (
  <IconSvg {...props}>
    <path d="M24 13c-5 6-7 12-4 18l11 20c3 5 8 6 12 3l8-6" />
    <path d="M76 13c5 6 7 12 4 18L69 51c-3 5-8 6-12 3l-8-6" />
    <ellipse cx="50" cy="70" rx="18" ry="8" />
    <ellipse cx="50" cy="83" rx="13" ry="6" />
    <path d="M29 29c7-2 12 1 17 8M71 29c-7-2-12 1-17 8" />
  </IconSvg>
);

export const EpilationIcon = (props) => (
  <IconSvg {...props}>
    <path d="m18 18 33 31-8 8-33-31zM51 49l18 18M58 59l18 18" />
    <path d="M14 78c8-4 16-4 24 0M18 88c7-3 14-3 21 0" />
    <path d="M63 73c0-9 7-16 16-16M70 80c0-9 7-16 16-16" />
  </IconSvg>
);

export const CilsIcon = (props) => (
  <IconSvg {...props}>
    <path d="M12 41c10-15 24-22 38-22s28 7 38 22c-14-6-28-9-38-9s-24 3-38 9Z" />
    <path d="M12 52c12 13 25 19 38 19s26-6 38-19c-10 4-25 7-38 7s-28-3-38-7Z" />
    <path d="M18 40 10 29M28 34 24 21M40 31 38 17M53 31l2-14M65 34l5-13M78 40l8-11" />
  </IconSvg>
);

export const SpaIcon = (props) => (
  <IconSvg {...props}>
    <path d="M50 55c-12-9-15-22 0-39 15 17 12 30 0 39Z" />
    <path d="M48 55c-17 1-28-7-30-24 17 1 28 8 30 24ZM52 55c17 1 28-7 30-24-17 1-28 8-30 24Z" />
    <path d="M17 64c12 9 54 9 66 0M25 77c14 6 36 6 50 0" />
    <path d="M38 38c-6-8-5-16 0-23M62 38c6-8 5-16 0-23" />
  </IconSvg>
);

export const TatouageIcon = (props) => (
  <IconSvg {...props}>
    <path d="m21 22 18-9 29 29-9 18-17 8-29-29z" />
    <path d="m39 13 48 48M31 31l38 38M21 61 8 78h14l13-13" />
    <path d="M73 80c0-9 7-16 16-16-2 6-5 12-11 16-5 4-11 2-11-4 0-6 5-10 11-10 0 8-3 14-10 18" />
  </IconSvg>
);

export const PiercingIcon = (props) => (
  <IconSvg {...props}>
    <path d="M70 20c-18-9-37 2-42 21-5 18 6 38 24 40 11 1 18-6 18-16 0-7-5-11-11-11-6 0-10 4-10 10" />
    <path d="M42 25c-8 9-10 18-7 30M47 64c-4 5-2 13 4 15" />
    <circle cx="64" cy="55" r="8" />
    <path d="M64 47v-9M64 72v9" />
  </IconSvg>
);

export const HomeCoiffureIcon = CoiffureIcon;
export const HomePerruqueIcon = PerruqueIcon;
export const HomeTressesIcon = TressesIcon;

// Crops exacts de la planche de référence utilisée par la section Catégories.
export const CATEGORY_REFERENCE_ICONS = {
  tous: "/category-reference/tous.png",
  coiffure: "/category-reference/coiffure.png",
  perruque: "/category-reference/perruque.png",
  tresses: "/category-reference/tresses.png",
  extensions: "/category-reference/extensions.png",
  maquillage: "/category-reference/maquillage.png",
  ongles: "/category-reference/ongles.png",
  pedicure: "/category-reference/pedicure.png",
  soin: "/category-reference/soin.png",
  barbe: "/category-reference/barbe.png",
  massage: "/category-reference/massage.png",
  epilation: "/category-reference/epilation.png",
  cils: "/category-reference/cils.png",
  spa: "/category-reference/spa.png",
  tatouage: "/category-reference/tatouage.png",
  piercing: "/category-reference/piercing.png",
};

export const BEAUTY_CATEGORY_ICONS = {
  tous: TousIcon,
  coiffure: CoiffureIcon,
  perruque: PerruqueIcon,
  tresses: TressesIcon,
  extensions: ExtensionsIcon,
  maquillage: MaquillageIcon,
  ongles: OnglesIcon,
  pedicure: PedicureIcon,
  soin: SoinIcon,
  barbe: BarbeIcon,
  massage: MassageIcon,
  epilation: EpilationIcon,
  cils: CilsIcon,
  spa: SpaIcon,
  tatouage: TatouageIcon,
  piercing: PiercingIcon,
};
