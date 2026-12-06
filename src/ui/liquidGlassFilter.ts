/**
 * Generates an inline SVG displacement map (curved rounded-rect bevel lens)
 * for authentic Apple Liquid Glass optical refraction via `backdrop-filter: url(#gtl-liquid-refract)`.
 *
 * Center stays neutral (#808000 = zero displacement) so card typography remains razor sharp,
 * while the outer curved bevel smoothly bends background light like a thick glass lens.
 */
function buildLensDisplacementDataUri(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
    <defs>
      <linearGradient id="gx" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#ff8000"/>
        <stop offset="12%" stop-color="#808000"/>
        <stop offset="88%" stop-color="#808000"/>
        <stop offset="100%" stop-color="#008000"/>
      </linearGradient>
      <linearGradient id="gy" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#80ff00"/>
        <stop offset="12%" stop-color="#808000"/>
        <stop offset="88%" stop-color="#808000"/>
        <stop offset="100%" stop-color="#800000"/>
      </linearGradient>
    </defs>
    <rect width="256" height="256" fill="#808000"/>
    <rect width="256" height="256" fill="url(#gx)" style="mix-blend-mode:normal" opacity="0.5"/>
    <rect width="256" height="256" fill="url(#gy)" style="mix-blend-mode:overlay" opacity="0.85"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const LIQUID_LENS_MAP_URI = buildLensDisplacementDataUri();
