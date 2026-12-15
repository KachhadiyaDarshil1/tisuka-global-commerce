import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pub = path.resolve(__dirname, '../public/images');

for (const dir of ['products', 'categories', 'brands']) {
  fs.mkdirSync(path.join(pub, dir), { recursive: true });
}

function makeProductSvg({ title, subtitle, bg1, bg2, accent, shape }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 960" width="800" height="960">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="44%" r="42%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="24" stdDeviation="24" flood-color="#0f172a" flood-opacity="0.18"/>
    </filter>
  </defs>
  <rect width="800" height="960" fill="url(#bg)"/>
  <circle cx="400" cy="420" r="320" fill="url(#glow)"/>
  <g filter="url(#shadow)">
    ${shape}
  </g>
  <text x="64" y="840" font-family="Georgia, serif" font-size="28" fill="#0f172a" opacity="0.85">${title}</text>
  <text x="64" y="878" font-family="system-ui, sans-serif" font-size="16" letter-spacing="3" fill="#475569">${subtitle.toUpperCase()}</text>
</svg>`;
}

const products = {
  'headphones-obsidian.svg': makeProductSvg({
    title: 'Kinetix Reference ANC',
    subtitle: '40mm Beryllium Studio Acoustics',
    bg1: '#f5f5f4',
    bg2: '#e7e5e4',
    accent: '#b45309',
    shape: `
      <path d="M230 430 C230 230 570 230 570 430" fill="none" stroke="#1e293b" stroke-width="26" stroke-linecap="round"/>
      <path d="M250 430 C250 255 550 255 550 430" fill="none" stroke="#b45309" stroke-width="4" stroke-linecap="round"/>
      <rect x="180" y="395" width="84" height="165" rx="38" fill="#0f172a"/>
      <rect x="536" y="395" width="84" height="165" rx="38" fill="#0f172a"/>
      <ellipse cx="222" cy="478" rx="22" ry="52" fill="#334155"/>
      <ellipse cx="578" cy="478" rx="22" ry="52" fill="#334155"/>
    `,
  }),
  'watch-meridian.svg': makeProductSvg({
    title: 'Chronos Meridian 40mm',
    subtitle: 'Automatic Sapphire Horology',
    bg1: '#f8fafc',
    bg2: '#e2e8f0',
    accent: '#0f172a',
    shape: `
      <rect x="335" y="160" width="130" height="540" rx="18" fill="#78350f"/>
      <circle cx="400" cy="430" r="145" fill="#cbd5e1" stroke="#334155" stroke-width="10"/>
      <circle cx="400" cy="430" r="122" fill="#0f172a"/>
      <circle cx="400" cy="430" r="110" fill="none" stroke="#b45309" stroke-width="1.5" stroke-dasharray="4 14"/>
      <line x1="400" y1="430" x2="400" y2="345" stroke="#f8fafc" stroke-width="6" stroke-linecap="round"/>
      <line x1="400" y1="430" x2="465" y2="460" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
      <circle cx="400" cy="430" r="9" fill="#f59e0b"/>
    `,
  }),
  'weekender-leather.svg': makeProductSvg({
    title: 'Nomad Heritage 42L',
    subtitle: 'Full-Grain Vegetable-Tanned Leather',
    bg1: '#faf5ef',
    bg2: '#ede0d4',
    accent: '#92400e',
    shape: `
      <path d="M310 315 C310 235 490 235 490 315" fill="none" stroke="#451a03" stroke-width="18" stroke-linecap="round"/>
      <rect x="175" y="315" width="450" height="275" rx="34" fill="#78350f"/>
      <rect x="195" y="335" width="410" height="235" rx="24" fill="#92400e"/>
      <line x1="175" y1="410" x2="625" y2="410" stroke="#d97706" stroke-width="5"/>
      <rect x="360" y="395" width="80" height="30" rx="8" fill="#fbbf24"/>
    `,
  }),
  'lamp-brass.svg': makeProductSvg({
    title: 'Lumina Solis Brass',
    subtitle: 'CRI 97+ Architectural Task Light',
    bg1: '#fafaf9',
    bg2: '#e7e5e4',
    accent: '#d97706',
    shape: `
      <ellipse cx="400" cy="610" rx="130" ry="26" fill="#1e293b"/>
      <rect x="386" y="290" width="24" height="320" rx="8" fill="#b45309"/>
      <path d="M235 280 L555 245 L585 305 L265 320 Z" fill="#d97706"/>
      <ellipse cx="420" cy="330" rx="135" ry="20" fill="#fef3c7" opacity="0.75"/>
    `,
  }),
  'keyboard-cnc.svg': makeProductSvg({
    title: 'Aurelia Tactile 75%',
    subtitle: 'CNC 6063 Aluminum Gasket Mount',
    bg1: '#f1f5f9',
    bg2: '#cbd5e1',
    accent: '#0f172a',
    shape: `
      <rect x="145" y="325" width="510" height="235" rx="22" fill="#1e293b"/>
      <rect x="168" y="348" width="464" height="188" rx="12" fill="#334155"/>
      <rect x="184" y="365" width="54" height="34" rx="6" fill="#b45309"/>
      <rect x="248" y="365" width="320" height="34" rx="6" fill="#e2e8f0"/>
      <rect x="578" y="365" width="38" height="34" rx="6" fill="#94a3b8"/>
      <rect x="184" y="410" width="432" height="34" rx="6" fill="#f8fafc"/>
      <rect x="184" y="455" width="432" height="34" rx="6" fill="#e2e8f0"/>
      <rect x="260" y="498" width="220" height="24" rx="6" fill="#cbd5e1"/>
    `,
  }),
  'dac-amp.svg': makeProductSvg({
    title: 'Kinetix Pulse DAC',
    subtitle: 'Dual ESS Sabre Balanced Amp',
    bg1: '#f8fafc',
    bg2: '#e2e8f0',
    accent: '#b45309',
    shape: `
      <rect x="275" y="235" width="250" height="390" rx="28" fill="#0f172a"/>
      <rect x="295" y="260" width="210" height="340" rx="18" fill="#1e293b"/>
      <circle cx="400" cy="400" r="58" fill="#b45309"/>
      <circle cx="400" cy="400" r="40" fill="#0f172a"/>
      <circle cx="350" cy="540" r="14" fill="#fbbf24"/>
      <circle cx="450" cy="540" r="18" fill="#fbbf24"/>
    `,
  }),
  'purifier-aero.svg': makeProductSvg({
    title: 'Lumina Aero H13',
    subtitle: 'Whisper-Quiet Acoustic HEPA Purifier',
    bg1: '#fafaf9',
    bg2: '#e5e5e5',
    accent: '#0f172a',
    shape: `
      <rect x="270" y="210" width="260" height="410" rx="125" fill="#d6d3d1"/>
      <rect x="285" y="225" width="230" height="380" rx="115" fill="#f5f5f4"/>
      <ellipse cx="400" cy="245" rx="90" ry="20" fill="#1e293b"/>
      <rect x="285" y="420" width="230" height="175" rx="20" fill="#a8a29e" opacity="0.45"/>
    `,
  }),
  'tech-folio.svg': makeProductSvg({
    title: 'Nomad Tech Folio',
    subtitle: 'RFID-Shielded Pebbled Leather',
    bg1: '#f5f5f4',
    bg2: '#d6d3d1',
    accent: '#b45309',
    shape: `
      <rect x="220" y="265" width="360" height="350" rx="28" fill="#0f172a"/>
      <line x1="400" y1="265" x2="400" y2="615" stroke="#b45309" stroke-width="5"/>
      <rect x="260" y="320" width="100" height="160" rx="10" fill="#1e293b"/>
      <rect x="440" y="320" width="100" height="100" rx="10" fill="#1e293b"/>
    `,
  }),
  'bundle-executive.svg': makeProductSvg({
    title: 'Executive Suite Bundle',
    subtitle: 'Headphones + Leather Weekender + Folio',
    bg1: '#fefce8',
    bg2: '#e7e5e4',
    accent: '#b45309',
    shape: `
      <rect x="190" y="340" width="330" height="220" rx="28" fill="#78350f"/>
      <circle cx="515" cy="360" r="115" fill="#0f172a"/>
      <circle cx="515" cy="360" r="78" fill="none" stroke="#f59e0b" stroke-width="8"/>
    `,
  }),
  'placeholder.svg': makeProductSvg({
    title: 'Aurelia Global',
    subtitle: 'Atelier Collection',
    bg1: '#f8fafc',
    bg2: '#e2e8f0',
    accent: '#b45309',
    shape: `<circle cx="400" cy="420" r="140" fill="#0f172a"/>`,
  }),
};

for (const [name, svg] of Object.entries(products)) {
  fs.writeFileSync(path.join(pub, 'products', name), svg, 'utf8');
}

const catColors = {
  'audio.svg': ['#0f172a', '#b45309', 'Audio'],
  'timepieces.svg': ['#1e293b', '#d97706', 'Horology'],
  'travel.svg': ['#78350f', '#f59e0b', 'Carry'],
  'desk.svg': ['#334155', '#fbbf24', 'Studio'],
  'smarthome.svg': ['#475569', '#f59e0b', 'Living'],
  'bundles.svg': ['#0f172a', '#d97706', 'Bundles'],
};
for (const [name, [c1, c2, label]] of Object.entries(catColors)) {
  fs.writeFileSync(
    path.join(pub, 'categories', name),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect width="600" height="400" fill="${c1}"/><circle cx="460" cy="110" r="140" fill="${c2}" opacity="0.22"/><text x="44" y="330" font-family="Georgia,serif" font-size="42" fill="#f8fafc">${label}</text></svg>`,
    'utf8',
  );
}

for (const slug of ['aurelia-atelier', 'kinetix-acoustics', 'chronos-lab', 'lumina-living', 'nomad-craft']) {
  const title = slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  fs.writeFileSync(
    path.join(pub, 'brands', `${slug}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" rx="16" fill="#f8fafc" stroke="#e2e8f0"/><text x="160" y="68" text-anchor="middle" font-family="Georgia,serif" font-size="22" font-weight="bold" fill="#0f172a">${title}</text></svg>`,
    'utf8',
  );
}

console.log('Generated SVG studio product, category, and brand assets.');
