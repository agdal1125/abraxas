// All engraving is static. No text, item label or player input goes into SVG markup.
const orbit = `
  <circle r="27" fill="#ddd6ef" stroke="#b6abd7" stroke-width=".9"/>
  <circle r="24" fill="#f1ecfb" stroke="#fff" stroke-width="1.5"/>
  <path d="M-21-21 0-29 21-21 29 0 21 21 0 29-21 21-29 0Z" fill="none" stroke="#8d7bb3" stroke-width=".72"/>
  <path class="flare" d="M0-35 6-15 25-25 15-6 35 0 15 6 25 25 6 15 0 35-6 15-25 25-15 6-35 0-15-6-25-25-6-15Z"/>
  ${[45,135,225,315].map(a => `<path transform="rotate(${a})" d="M0-30 2-26 0-22-2-26Z" fill="#fffdf5" stroke="#846aab" stroke-width=".8"/>`).join("")}`;

// Moon, triangle, flower and diamond give the four tones different silhouettes even in greyscale.
const charms = [
  "M4-6A7 7 0 1 0 6 4 6 6 0 0 1 4-6Z",
  "M0-7 7 5H-7ZM0-1-1.8 2H1.8Z",
  "M-3-3C-4-10 4-10 3-3 10-4 10 4 3 3 4 10-4 10-3 3-10 4-10-4-3-3ZM0-1.8A1.8 1.8 0 1 0 .1-1.8Z",
  "M0-8 6 0 0 8-6 0ZM0-3-2.2 0 0 3 2.2 0Z",
];
const prism = [0,90,180,270].map(a => `<g transform="rotate(${a})">
  <path d="M-10-10 0-33 10-10 0 0Z" class="dark" stroke="#473663" stroke-width="1.15" stroke-linejoin="round"/>
  <path d="M-9-10 0-31V0Z" class="light"/>
  <path d="M-9-10 0-31-3-13Z" fill="white" opacity=".65"/>
  <path d="M0-28 3-15 0-13Z" fill="#fffbef" opacity=".6"/>
</g>`).join("");
const cone = `
  <path class="dark" d="M0-30 11-22 19-8 20 10 13 23 0 31-13 23-20 10-19-8-11-22Z" stroke="#513653" stroke-width="1.5"/>
  <path class="light" d="M0-29 0 29-12 22-19 10-18-8-10-22Z"/>
  <path d="M-12-17-3-12 0-16 3-12 12-17M-17-8-12-5M17-8 12-5M-17 4-11 9M17 4 11 9M-14 14-6 20 0 16 6 20 14 14M-6 23 0 27 6 23" fill="none" stroke="#efc499" stroke-width="2"/>
  <path d="M0-31 2-26 6-24 2-22 0-17-2-22-6-24-2-26Z" fill="#fff6ec"/>`;
const leaf = `
  <path d="M0 18V32" stroke="#534458" stroke-width="3"/>
  <path class="dark" d="M0-31 16-14 20 1 15 14 0 26-15 14-20 1-16-14Z" stroke="#4f3c63" stroke-width="1.5"/>
  <path class="light" d="M0-30V25L-14 14-19 1-15-13Z"/>
  <path d="M0 24V-25M-12-14 0-6 12-14M-16-4 0 7 16-4M-14 7 0 17 14 7" fill="none" stroke="#fff7d5" opacity=".74" stroke-width="1.6"/>
  <path d="M-1-29-13-10-16-6-14-14Z" fill="#fff" opacity=".6"/>`;

export function ribbonArt(index: number, field: boolean): string {
  return `<svg viewBox="-36 -36 72 72">${orbit}${field ? index ? leaf : cone : prism}
    <circle r="11.6" fill="#43305e" stroke="#fff7e6" stroke-width="1.6"/>
    <path d="${charms[index]}" fill-rule="evenodd" fill="#fff9e8"/>
  </svg>`;
}


// Pomu's arch has a copper inner rim and a bed of coals below the serving dish.
const column = `
  <path d="M11 87V43L30 18 60 7H80V29H62L45 38 36 57V87Z" fill="#7a6da6" stroke="#493674" stroke-width="2"/>
  <path d="M12 43 31 19 60 8H80V13H62L35 23 19 46V80H12Z" fill="#a99bd6"/>
  <path d="M12 70H34V84H12ZM28 48 40 30 58 21 80 19V30H62L45 39 36 58V83H28Z" fill="#584a8d"/>
  <path d="M9 43H34V49H9ZM8 72H35V79H8Z" fill="#4e3c79" stroke="#3c2859"/>
  <path d="M9 43H34V46H9ZM8 72H35V75H8Z" fill="#b6a7de"/>
  <path d="M21 51 24 58 29 61 24 64 21 70 18 64 13 61 18 58Z" fill="#f5eafd"/>
  <path d="M21 57 23 61 21 65 19 61Z" fill="#7b71ad"/>
  <path d="M30 19 44 33M60 8 66 25" stroke="#514171" stroke-width="1.4"/>
  <path d="M20 38 27 29M44 20 54 16" stroke="#fce5ec" stroke-width="2.5"/>
  <path d="M12 83 5 80V61L10 67Z" fill="#756699"/>
  <path d="M9 84 0 81V72L6 77Z" fill="#ad98c7"/>`;

export function hearthArt(sweet: string): string {
  return `<svg viewBox="0 0 160 96">
    <path d="M21 87V51L36 29 64 17H96L124 29 139 51V87Z" fill="#39284e" stroke="#302046" stroke-width="3"/>
    ${column}<g transform="translate(160) scale(-1 1)">${column}</g>
    <path d="M33 87V54L44 36 62 26H98L116 36 127 54V87Z" fill="#a85e62" stroke="#453263" stroke-width="3"/>
    <path d="M38 86V55L48 39 64 30H96L112 39 122 55V86" fill="#291d40" stroke="#ffd0a6" stroke-width="2.5"/>
    <path d="M65 6H95L90 22 80 32 70 22Z" fill="#4e3874"/>
    <path d="M80 1 90 12 80 26 70 12Z" fill="#b3a0e9" stroke="#41305b" stroke-width="1.8"/>
    <path d="M80 2V13L71 12Z" fill="#fff9fb"/><path d="M80 13 89 12 80 25Z" fill="#8062b1"/>
    <g class="embers">
      <path fill="#71405c" d="M40 86V62L50 50 70 45H90L110 50 120 62V86Z"/>
      <path fill="#b05556" d="M40 86V73L54 57 56 65 70 52 86 64 99 47 104 68 115 56 120 73V86Z"/>
      <path fill="#ff9364" d="M40 86 47 71 51 76 61 61 77 74 92 57 99 71 109 66 114 78 120 86Z"/>
      <path d="M54 49 56 55 58 49 56 44ZM98 41 100 43 102 41 100 38ZM106 49 108 57 110 49 108 43Z" fill="#ffc3a0"/>
    </g>
    <path d="M48 78H112L107 84H53Z" fill="#8d5676" stroke="#311f4c" stroke-width="2"/>
    <path d="M48 78H112" stroke="#fff0dc" stroke-width="2.5"/>
    <g class="bread" transform="translate(36 29) scale(1.1)">${sweet}</g>
    <path d="M7 83H153L158 88V95H2V88Z" fill="#493873" stroke="#3d2a60" stroke-width="1.5"/>
    <path d="M8 84H152L156 88H4Z" fill="#a494ca"/>
    <path d="M12 91H34M126 91H148" stroke="#7869aa" stroke-width="2"/>
    <path d="M44 91H116" stroke="#eca383" stroke-width="2" stroke-dasharray="5 4"/>
  </svg>`;
}


// Selen's stones have a common cut. Keep their Roman numerals in HTML.
export const STONE = `<svg viewBox="0 0 48 92" preserveAspectRatio="none">
  <path d="M0 92V8L8 0H40L48 8V92Z" fill="var(--shade)"/>
  <path d="M2 88V9L10 2H38L42 7 35 14V85Z" fill="var(--tone)"/>
  <path d="M2 9 10 2H38L30 9H9L6 83 2 88Z" fill="#fff" opacity=".41"/>
  <path d="M9 9 24 4 39 9 34 25 24 31 14 25Z" fill="#fff" opacity=".2"/>
  <path d="M38 10 46 9V88L38 82Z" fill="#2d2055" opacity=".22"/>
  <path d="M5 74H43M5 77H43M22 5H26M5 55V38M43 55V38" fill="none" stroke="#35245b" opacity=".5"/>
  <path d="M24 8 27 15 33 19 27 22 24 29 21 22 15 19 21 15Z" fill="#fff4ee" stroke="#453360" stroke-width="1.1"/>
  <path d="M24 16 26 19 24 22 22 19Z" fill="#3d3058"/>
  <path d="M13 60 24 67 35 60M7 56 24 70 41 56" fill="none" opacity=".75" stroke="#fff7ea" stroke-width="1.5"/>
  <path d="M3 82H45L48 92H0Z" fill="#382857" opacity=".5"/>
  <path d="M4 82H44" stroke="#f3e6ec" stroke-width="2"/>
  <path d="M24 80 29 85 24 90 19 85Z" fill="#f3e6ec"/>
</svg>`;

// Tors's key tooth is the only long ivory tooth. The pointer and its registration
// mark lie on the same radius so even a stationary, monochrome wheel reads clearly.
const teeth = Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45})">
  ${i ? `<path class="tooth" d="M-7-19-5-29H5L7-19Z" stroke="#28405b" stroke-width="1.6"/>
    <path d="M-5-22-4-28H4L2-26H-2L-3-22Z" fill="#dcfffb" opacity=".7"/>`
  : `<path d="M-7-20-5-30 0-34 5-30 7-20Z" fill="#fff8dc" stroke="#2b204e" stroke-width="2"/>
    <path d="M0-30 3-25H-3Z" fill="#231d42"/>`}
</g>`).join("");
export const WHEEL = `<svg viewBox="-36 -36 72 72">
  <g class="gear-body">
    ${teeth}
    <circle class="rim" r="22" stroke="#442d49" stroke-width="1.6"/>
    <circle r="20" stroke="#fff7d6" stroke-width="1.2" fill="none"/>
    <circle class="face" r="15.5" stroke="#775264" stroke-width="1.6"/>
    <path class="spoke" d="M-16-3H16V3H-16ZM-3-16H3V16H-3Z"/>
    ${[45,135,225,315].map(a => `<g transform="rotate(${a})">
      <circle cy="-18" r="1.4" fill="#493054"/>
      <path d="M-4-12Q0-14 4-12L0-8Z" fill="#684e73"/>
    </g>`).join("")}
    <path d="M0-13 4-4 11 0 4 4 0 11-4 4-11 0-4-4Z" fill="#342754"/>
    <path d="M0-8 2-2 6 0 2 2 0 6-2 2-6 0-2-2Z" fill="#fef8da"/>
  </g>
</svg>`;
export const POINTER = `<svg viewBox="0 0 22 14">
  <path d="M1 1H21L11 13Z" fill="currentColor"/>
  <path d="M7 4H15L11 9Z" fill="#fff7df"/>
</svg>`;


// Shallow, low-contrast silhouettes at the edges leave the centre free for play.
const landmarks = {
  ribbons: `<path d="M3 84V76H9V68H15V45L19 38 23 45V68H38V47L42 37 46 47V75H53V87ZM12 50H26V54H12ZM35 48H49V52H35Z"/>
    <path fill="none" stroke="#afa0d3" stroke-width="1.5" d="M-1 35Q12 55 19 40Q32 57 42 40Q53 53 65 43"/>
    <path d="M1 39 4 49 7 44ZM23 44 25 53 28 47ZM31 48 35 55 36 47ZM45 44 48 53 50 46Z"/>
    <circle cx="30" cy="25" r="10" fill="#fff8ed" stroke="#b1a4d4" stroke-width="1.4"/>
    <circle cx="30" cy="25" r="15" fill="none" stroke="#b5a6d9" stroke-width="5" stroke-dasharray="2 6"/>`,
  oven: `<path d="M0 82V52L12 42H20V27L26 18 32 27V49L44 62V82ZM16 26H36V32H16ZM44 82V70L55 60 65 70V82Z"/>
    <path fill="none" stroke="#f9f2ff" stroke-width="4" d="M26 19C43 11 13 7 38 0"/>`,
  shelf: `<path d="M0 86V61L8 51 17 61V45L29 29 41 45V64L48 57 56 67V86ZM11 46H46V50H11ZM25 32V25H33V32Z"/>
    <path d="M26 73V56L29 53 32 56V73ZM5 75V66H10V75ZM46 75V68H50V75Z" fill="#ede7f9"/>
    <path d="M59 10A14 14 0 1 0 70 30 13 13 0 0 1 59 10Z" fill="#fcf7ff" stroke="#b4a8d8"/>`,
  gears: `<path d="M7 88V60Q29 78 50 60V88ZM17 74V65H40V74Z"/>
    <g transform="translate(28 48)" fill="none" stroke="#b5a9d9">
      <circle r="24" stroke-width="6"/><circle r="30" stroke-width="9" stroke-dasharray="8 8"/>
      <ellipse rx="15" ry="27" transform="rotate(34)" stroke-width="1.8"/>
      <ellipse rx="27" ry="8" transform="rotate(34)" stroke-width="2"/>
      <circle r="5" fill="white" stroke-width="2"/>
    </g>`,
};
export function edgeArt(kind: keyof typeof landmarks): string {
  const hills = `<path fill="#d9d1ed" d="M0 64 45 44 53 60 69 50 92 83 126 100H0Z"/>
    <path fill="#faf7ff" d="M35 49 45 44 51 57 45 52 42 55Z"/>
    <path fill="#cdc2e7" d="M0 71 32 65 48 74 64 71 82 86 108 89 126 101H0Z"/>`;
  const trees = `<path d="M-4 101 6 75 12 75 19 47 29 76 36 76 41 59 47 77 54 70 59 85 80 85 105 101Z"/>
    <path fill="#eee7ff" d="M19 49 20 70 12 75ZM41 60 42 76 36 76Z"/>`;
  const stars = `<path d="M82 47 86 31 104 25 118 12" stroke="#b8a7dc" fill="none"/>
    <circle cx="82" cy="47" r="2"/><circle cx="104" cy="25" r="2.3"/><circle cx="118" cy="12" r="1.5"/>
    <path d="M86 23 88 29 93 31 88 33 86 40 84 33 79 31 84 29Z" fill="#fffdf6" stroke="#b5a5d5"/>`;
  const bottom = `<path d="M0 78 23 80 42 87 78 92 100 101H0Z" fill="#afa1d5"/>
    <path d="M0 91 34 89 55 101H0Z" fill="#c3b6e6"/>`;
  const svg = (middle: string) => `<svg viewBox="0 0 126 104" preserveAspectRatio="xMinYMax meet" fill="#b7aad9">${hills}${middle}${bottom}</svg>`;
  return svg(stars + landmarks[kind]) + svg(stars + trees);
}
