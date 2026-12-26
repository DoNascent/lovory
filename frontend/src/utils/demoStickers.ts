/**
 * Generates crisp, adorable die-cut / polaroid SVG data URLs for the initial demo rooms
 * so the 3D miniature room feels alive immediately with zero external image dependencies.
 */

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export const DEMO_STICKER_TICKET = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" width="320" height="220">
  <defs>
    <filter id="sh" x="-12%" y="-12%" width="124%" height="124%">
      <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.22"/>
    </filter>
  </defs>
  <g filter="url(#sh)">
    <rect x="14" y="16" width="292" height="184" rx="22" fill="#FFFFFF"/>
    <rect x="24" y="26" width="272" height="164" rx="14" fill="#FBE8D3" stroke="#E0B089" stroke-width="3"/>
    <circle cx="24" cy="108" r="14" fill="#FFFFFF"/>
    <circle cx="296" cy="108" r="14" fill="#FFFFFF"/>
    <line x1="212" y1="32" x2="212" y2="184" stroke="#D99B72" stroke-width="2.5" stroke-dasharray="6 6"/>
    <text x="46" y="68" font-family="Georgia,serif" font-size="16" font-weight="bold" fill="#8C583A" letter-spacing="2">CINEMA TICKET</text>
    <text x="46" y="106" font-family="sans-serif" font-size="26" font-weight="bold" fill="#3A2E28">情书 · 重映</text>
    <text x="46" y="138" font-family="sans-serif" font-size="14" fill="#8C6B58">5排 07座 &amp; 08座</text>
    <text x="46" y="166" font-family="monospace" font-size="13" fill="#B57B5A">2025.02.14  19:30</text>
    <g transform="translate(230,72)">
      <path d="M24 38 C24 38 4 24 4 12 C4 5 10 0 16 0 C20 0 23 2 24 6 C25 2 28 0 32 0 C38 0 44 5 44 12 C44 24 24 38 24 38 Z" fill="#E06D62"/>
      <text x="24" y="66" text-anchor="middle" font-family="monospace" font-size="11" fill="#8C583A">NO.0520</text>
    </g>
  </g>
</svg>
`);

export const DEMO_STICKER_BEAR = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 300" width="260" height="300">
  <defs>
    <filter id="sh2" x="-15%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#4A3426" flood-opacity="0.22"/>
    </filter>
  </defs>
  <g filter="url(#sh2)">
    <!-- White die-cut silhouette -->
    <g fill="#FFFFFF" stroke="#FFFFFF" stroke-width="24" stroke-linejoin="round">
      <circle cx="84" cy="74" r="30"/>
      <circle cx="176" cy="74" r="30"/>
      <circle cx="130" cy="116" r="56"/>
      <ellipse cx="130" cy="212" rx="60" ry="64"/>
      <ellipse cx="72" cy="198" rx="22" ry="30"/>
      <ellipse cx="188" cy="198" rx="22" ry="30"/>
      <ellipse cx="98" cy="264" rx="24" ry="18"/>
      <ellipse cx="162" cy="264" rx="24" ry="18"/>
    </g>
    <!-- Plush Bear -->
    <circle cx="84" cy="74" r="28" fill="#C68E5E"/>
    <circle cx="84" cy="74" r="15" fill="#E9C3A3"/>
    <circle cx="176" cy="74" r="28" fill="#C68E5E"/>
    <circle cx="176" cy="74" r="15" fill="#E9C3A3"/>
    <ellipse cx="72" cy="198" rx="21" ry="28" fill="#BC8353" transform="rotate(18 72 198)"/>
    <ellipse cx="188" cy="198" rx="21" ry="28" fill="#BC8353" transform="rotate(-18 188 198)"/>
    <ellipse cx="130" cy="212" rx="56" ry="60" fill="#CE9767"/>
    <ellipse cx="130" cy="216" rx="34" ry="38" fill="#F2D7BD"/>
    <ellipse cx="98" cy="262" rx="22" ry="16" fill="#B57B4C"/>
    <ellipse cx="162" cy="262" rx="22" ry="16" fill="#B57B4C"/>
    <circle cx="130" cy="116" r="54" fill="#D59E6E"/>
    <ellipse cx="130" cy="130" rx="24" ry="19" fill="#F6DFC9"/>
    <ellipse cx="130" cy="123" rx="9" ry="6.5" fill="#4A3224"/>
    <path d="M122 135 Q130 142 138 135" fill="none" stroke="#4A3224" stroke-width="3" stroke-linecap="round"/>
    <circle cx="109" cy="110" r="6" fill="#3B271C"/>
    <circle cx="107" cy="108" r="2" fill="#FFFFFF"/>
    <circle cx="151" cy="110" r="6" fill="#3B271C"/>
    <circle cx="149" cy="108" r="2" fill="#FFFFFF"/>
    <ellipse cx="96" cy="125" rx="9" ry="5" fill="#F09A93" opacity="0.7"/>
    <ellipse cx="164" cy="125" rx="9" ry="5" fill="#F09A93" opacity="0.7"/>
    <!-- Red scarf -->
    <rect x="86" y="156" width="88" height="20" rx="10" fill="#D96B63"/>
    <path d="M148 168 L168 206 L146 212 L134 172 Z" fill="#C75850"/>
  </g>
</svg>
`);

export const DEMO_STICKER_POLAROID = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 310" width="260" height="310">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F7C59F"/>
      <stop offset="55%" stop-color="#F4A896"/>
      <stop offset="100%" stop-color="#7B8CDE"/>
    </linearGradient>
    <filter id="sh3" x="-12%" y="-10%" width="124%" height="124%">
      <feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#3A2E28" flood-opacity="0.22"/>
    </filter>
  </defs>
  <g filter="url(#sh3)">
    <rect x="16" y="14" width="228" height="278" rx="6" fill="#FFFDF9"/>
    <rect x="30" y="28" width="200" height="200" rx="2" fill="url(#sky)"/>
    <circle cx="130" cy="148" r="34" fill="#FFF2B8" opacity="0.95"/>
    <path d="M30 176 Q85 164 135 178 T230 172 L230 228 L30 228 Z" fill="#5D6B9E"/>
    <path d="M30 198 Q95 188 150 202 T230 194 L230 228 L30 228 Z" fill="#46517D"/>
    <ellipse cx="130" cy="196" rx="34" ry="5" fill="#FFE6A8" opacity="0.65"/>
    <text x="130" y="264" text-anchor="middle" font-family="Georgia,serif" font-size="16" fill="#5C493E">那天的海边日落 🌅</text>
    <text x="130" y="282" text-anchor="middle" font-family="monospace" font-size="11" fill="#A08B7D">2025.08.19</text>
  </g>
</svg>
`);

export const DEMO_STICKER_MUG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 250" width="260" height="250">
  <defs>
    <filter id="sh4" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="7" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.22"/>
    </filter>
  </defs>
  <g filter="url(#sh4)">
    <g fill="#FFFFFF" stroke="#FFFFFF" stroke-width="24" stroke-linejoin="round">
      <rect x="52" y="76" width="132" height="138" rx="24"/>
      <circle cx="192" cy="142" r="30"/>
      <path d="M90 48 Q98 32 90 18"/>
      <path d="M120 44 Q128 28 120 14"/>
      <path d="M150 48 Q158 32 150 18"/>
    </g>
    <path d="M90 52 Q98 36 90 22" fill="none" stroke="#E2B89B" stroke-width="5" stroke-linecap="round"/>
    <path d="M120 48 Q128 32 120 18" fill="none" stroke="#E2B89B" stroke-width="5" stroke-linecap="round"/>
    <path d="M150 52 Q158 36 150 22" fill="none" stroke="#E2B89B" stroke-width="5" stroke-linecap="round"/>
    <path d="M180 112 C214 112 214 174 180 174" fill="none" stroke="#E89B93" stroke-width="18" stroke-linecap="round"/>
    <rect x="52" y="76" width="132" height="138" rx="24" fill="#F6C5BD"/>
    <ellipse cx="118" cy="84" rx="58" ry="12" fill="#8C5A3C"/>
    <path d="M118 164 C118 164 96 148 96 135 C96 127 103 122 110 122 C114 122 117 125 118 128 C119 125 122 122 126 122 C133 122 140 127 140 135 C140 148 118 164 118 164 Z" fill="#FFFDF9"/>
  </g>
</svg>
`);

export const DEMO_STICKER_LIGHTSTICK = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 320" width="220" height="320">
  <defs>
    <radialGradient id="orb" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="45%" stop-color="#E7D1FF"/>
      <stop offset="100%" stop-color="#A78BFA"/>
    </radialGradient>
    <filter id="sh5" x="-15%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#4B306A" flood-opacity="0.25"/>
    </filter>
  </defs>
  <g filter="url(#sh5)">
    <g fill="#FFFFFF" stroke="#FFFFFF" stroke-width="22" stroke-linejoin="round">
      <circle cx="110" cy="102" r="64"/>
      <rect x="92" y="160" width="36" height="126" rx="16"/>
    </g>
    <rect x="92" y="162" width="36" height="124" rx="16" fill="#F5F3FF" stroke="#C4B5FD" stroke-width="3"/>
    <circle cx="110" cy="206" r="9" fill="#F472B6"/>
    <circle cx="110" cy="102" r="62" fill="url(#orb)" stroke="#DDD6FE" stroke-width="4"/>
    <polygon points="110,60 121,88 151,90 127,108 135,137 110,120 85,137 93,108 69,90 99,88" fill="#FFF7B2" stroke="#F59E0B" stroke-width="2"/>
  </g>
</svg>
`);

export const DEMO_STICKER_PAW = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <defs>
    <filter id="sh6" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="7" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.2"/>
    </filter>
  </defs>
  <g filter="url(#sh6)">
    <circle cx="120" cy="120" r="92" fill="#FFFFFF"/>
    <circle cx="120" cy="120" r="80" fill="#FFE8CC" stroke="#F4B27D" stroke-width="4"/>
    <ellipse cx="120" cy="144" rx="36" ry="28" fill="#E88D67"/>
    <circle cx="80" cy="108" r="16" fill="#E88D67"/>
    <circle cx="106" cy="86" r="16" fill="#E88D67"/>
    <circle cx="136" cy="86" r="16" fill="#E88D67"/>
    <circle cx="160" cy="108" r="16" fill="#E88D67"/>
  </g>
</svg>
`);

export const DEMO_AMAO_LEASH = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 310" width="260" height="310">
  <defs><filter id="sa1" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.22"/></filter></defs>
  <g filter="url(#sa1)">
    <rect x="44" y="28" width="172" height="254" rx="34" fill="#FFFFFF"/>
    <rect x="58" y="42" width="144" height="226" rx="22" fill="#F6EBDD" stroke="#D9BE9E" stroke-width="3"/>
    <rect x="78" y="64" width="104" height="22" rx="8" fill="#B5835A"/>
    <circle cx="104" cy="75" r="5" fill="#E0B973"/><circle cx="156" cy="75" r="5" fill="#E0B973"/>
    <!-- Faded red leash -->
    <path d="M104 82 C92 140 88 205 110 232 C126 250 144 218 134 155 C128 118 112 96 104 82 Z" fill="none" stroke="#C85D4E" stroke-width="11" stroke-linecap="round"/>
    <!-- Brass key -->
    <circle cx="156" cy="106" r="14" fill="none" stroke="#C99E4E" stroke-width="6"/>
    <rect x="153" y="118" width="6" height="44" rx="3" fill="#C99E4E"/>
    <rect x="159" y="142" width="12" height="5" rx="2" fill="#C99E4E"/>
    <rect x="159" y="152" width="9" height="5" rx="2" fill="#C99E4E"/>
  </g>
</svg>
`);

export const DEMO_AMAO_COLLAR = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" width="260" height="260">
  <defs><filter id="sa2" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.22"/></filter></defs>
  <g filter="url(#sa2)">
    <circle cx="130" cy="126" r="98" fill="#FFFFFF"/>
    <ellipse cx="130" cy="112" rx="68" ry="44" fill="none" stroke="#5E7F8A" stroke-width="20"/>
    <ellipse cx="130" cy="112" rx="68" ry="44" fill="none" stroke="#85A7B3" stroke-width="4" stroke-dasharray="10 8"/>
    <circle cx="130" cy="174" r="24" fill="#D9B15F" stroke="#A67E32" stroke-width="4"/>
    <circle cx="130" cy="153" r="6" fill="none" stroke="#A67E32" stroke-width="4"/>
    <text x="130" y="180" text-anchor="middle" font-family="Georgia,serif" font-size="14" font-weight="bold" fill="#5A3F18">阿毛</text>
  </g>
</svg>
`);

export const DEMO_AMAO_COMB = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" width="260" height="260">
  <defs><filter id="sa3" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.22"/></filter></defs>
  <g filter="url(#sa3)">
    <circle cx="130" cy="130" r="96" fill="#FFFFFF"/>
    <g transform="rotate(-24 130 130)">
      <rect x="66" y="114" width="136" height="32" rx="14" fill="#B57E50" stroke="#8C5D36" stroke-width="3"/>
      <g stroke="#C6BEB5" stroke-width="4" stroke-linecap="round">
        <line x1="84" y1="84" x2="84" y2="114"/><line x1="98" y1="84" x2="98" y2="114"/>
        <line x1="112" y1="84" x2="112" y2="114"/><line x1="126" y1="84" x2="126" y2="114"/>
        <line x1="140" y1="84" x2="140" y2="114"/><line x1="154" y1="84" x2="154" y2="114"/>
        <line x1="168" y1="84" x2="168" y2="114"/>
      </g>
      <!-- Tuft of golden-white fur -->
      <path d="M105 98 Q122 82 140 94 Q152 104 134 110 Q114 114 105 98 Z" fill="#E3BC88"/>
      <path d="M116 96 Q128 88 136 98" fill="none" stroke="#F6EDE0" stroke-width="4" stroke-linecap="round"/>
    </g>
  </g>
</svg>
`);

export const DEMO_AMAO_CHEW = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 220" width="280" height="220">
  <defs><filter id="sa4" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.22"/></filter></defs>
  <g filter="url(#sa4)">
    <rect x="26" y="42" width="228" height="136" rx="46" fill="#FFFFFF"/>
    <g transform="rotate(-10 140 110)">
      <circle cx="76" cy="96" r="22" fill="#E9D6B8" stroke="#C5A87E" stroke-width="4"/>
      <circle cx="76" cy="126" r="22" fill="#E9D6B8" stroke="#C5A87E" stroke-width="4"/>
      <path d="M78 94 L182 94 L196 104 L184 114 L194 126 L78 128 Z" fill="#EFE0C6" stroke="#C5A87E" stroke-width="4" stroke-linejoin="round"/>
      <path d="M168 98 L178 106 L166 116 L176 124" fill="none" stroke="#C5A87E" stroke-width="3" stroke-linecap="round"/>
    </g>
  </g>
</svg>
`);

export const DEMO_AMAO_FOOD = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300" width="240" height="300">
  <defs><filter id="sa5" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.22"/></filter></defs>
  <g filter="url(#sa5)">
    <rect x="30" y="24" width="180" height="252" rx="28" fill="#FFFFFF"/>
    <path d="M56 78 L184 78 L194 252 Q194 260 184 260 L56 260 Q46 260 46 252 Z" fill="#D9B68C" stroke="#A67F53" stroke-width="4"/>
    <path d="M56 78 L184 78 L174 52 L66 52 Z" fill="#C49C6F" stroke="#A67F53" stroke-width="3"/>
    <!-- Wooden clip -->
    <rect x="102" y="42" width="36" height="26" rx="5" fill="#9E6A3F"/>
    <rect x="70" y="138" width="100" height="78" rx="12" fill="#FFF8EC"/>
    <circle cx="120" cy="174" r="14" fill="#D98B5F"/>
    <circle cx="102" cy="158" r="6" fill="#D98B5F"/><circle cx="114" cy="150" r="6" fill="#D98B5F"/>
    <circle cx="128" cy="150" r="6" fill="#D98B5F"/><circle cx="138" cy="158" r="6" fill="#D98B5F"/>
  </g>
</svg>
`);

export const DEMO_AMAO_BALL = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <defs><filter id="sa6" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#4A3426" flood-opacity="0.22"/></filter></defs>
  <g filter="url(#sa6)">
    <circle cx="120" cy="120" r="90" fill="#FFFFFF"/>
    <circle cx="120" cy="120" r="74" fill="#E8C258" stroke="#C49A33" stroke-width="4"/>
    <path d="M62 84 Q112 118 68 164" fill="none" stroke="#FFF9E6" stroke-width="8" stroke-linecap="round"/>
    <path d="M178 84 Q128 118 172 164" fill="none" stroke="#FFF9E6" stroke-width="8" stroke-linecap="round"/>
    <!-- Little scuffed bite patch -->
    <ellipse cx="140" cy="96" rx="14" ry="8" fill="#D9A842" opacity="0.7" transform="rotate(24 140 96)"/>
  </g>
</svg>
`);

export const DEMO_AMAO_PHOTO = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 310" width="260" height="310">
  <defs>
    <linearGradient id="sunbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFE0A3"/>
      <stop offset="100%" stop-color="#E6B27A"/>
    </linearGradient>
    <filter id="sa7" x="-12%" y="-10%" width="124%" height="124%"><feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#3A2E28" flood-opacity="0.24"/></filter>
  </defs>
  <g filter="url(#sa7)">
    <rect x="16" y="14" width="228" height="278" rx="6" fill="#FFFDF9"/>
    <rect x="30" y="28" width="200" height="200" rx="2" fill="url(#sunbg)"/>
    <!-- Golden sunlit dog portrait -->
    <polygon points="88,108 100,66 116,100" fill="#B07A47"/>
    <ellipse cx="164" cy="108" rx="18" ry="24" fill="#B07A47" transform="rotate(28 164 108)"/>
    <circle cx="130" cy="126" r="46" fill="#D7A468"/>
    <ellipse cx="130" cy="144" rx="22" ry="16" fill="#F6EDE0"/>
    <circle cx="114" cy="120" r="5" fill="#2E2018"/><circle cx="146" cy="120" r="5" fill="#2E2018"/>
    <ellipse cx="130" cy="136" rx="8" ry="5.5" fill="#2E2018"/>
    <path d="M122 146 Q130 153 138 146" fill="none" stroke="#4A3426" stroke-width="3" stroke-linecap="round"/>
    <rect x="94" y="170" width="72" height="16" rx="8" fill="#5E7F8A"/>
    <circle cx="130" cy="188" r="8" fill="#D9B15F"/>
    <text x="130" y="264" text-anchor="middle" font-family="Georgia,serif" font-size="15" fill="#5C493E">午后斜阳里的阿毛 🐾</text>
    <text x="130" y="282" text-anchor="middle" font-family="monospace" font-size="11" fill="#A08B7D">这些东西，我一样没扔</text>
  </g>
</svg>
`);
