// One-off: download latin subsets of the theme fonts so builds never call Google Fonts.
import fs from 'node:fs';
import path from 'node:path';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.0.0 Safari/537.36';

const SPECS = [
  { key: 'fraunces', family: 'Fraunces', query: 'Fraunces', weights: [400, 600, 700], variable: '--font-fraunces' },
  { key: 'jakarta', family: 'Plus Jakarta Sans', query: 'Plus+Jakarta+Sans', weights: [400, 500, 600, 700], variable: '--font-jakarta' },
  { key: 'cormorant', family: 'Cormorant Garamond', query: 'Cormorant+Garamond', weights: [500, 600, 700], variable: '--font-cormorant' },
  { key: 'manrope', family: 'Manrope', query: 'Manrope', weights: [400, 500, 600, 700], variable: '--font-manrope' },
  { key: 'bricolage', family: 'Bricolage Grotesque', query: 'Bricolage+Grotesque', weights: [500, 600, 700], variable: '--font-bricolage' },
  { key: 'dmSans', family: 'DM Sans', query: 'DM+Sans', weights: [400, 500, 600, 700], variable: '--font-dm-sans' },
  { key: 'playfair', family: 'Playfair Display', query: 'Playfair+Display', weights: [500, 600, 700], variable: '--font-playfair' },
  { key: 'publicSans', family: 'Public Sans', query: 'Public+Sans', weights: [400, 500, 600, 700], variable: '--font-public-sans' },
  { key: 'archivo', family: 'Archivo', query: 'Archivo', weights: [500, 600, 700], variable: '--font-archivo' },
  { key: 'jetbrainsMono', family: 'JetBrains Mono', query: 'JetBrains+Mono', weights: [400, 500, 600], variable: '--font-mono' },
  { key: 'spaceGrotesk', family: 'Space Grotesk', query: 'Space+Grotesk', weights: [400, 500, 600, 700], variable: '--font-space-grotesk' },
  { key: 'baloo', family: 'Baloo 2', query: 'Baloo+2', weights: [500, 600, 700, 800], variable: '--font-baloo' },
  { key: 'anton', family: 'Anton', query: 'Anton', weights: [400], variable: '--font-anton' },
  { key: 'instrumentSerif', family: 'Instrument Serif', query: 'Instrument+Serif', weights: [400], variable: '--font-instrument', italic: true },
];

const outDir = 'src/fonts';
fs.mkdirSync(outDir, { recursive: true });

function latinBlocks(css) {
  return css
    .split('@font-face')
    .slice(1)
    .map((block) => ({ block, isLatin: block.includes('U+0000-00FF') }))
    .filter((entry) => entry.isLatin);
}

async function fetchCss(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`CSS ${res.status} for ${url}`);
  return res.text();
}

const generated = [];

for (const spec of SPECS) {
  const axes = spec.weights.join(';');
  const url = `https://fonts.googleapis.com/css2?family=${spec.query}:wght@${axes}&display=swap`;
  const css = await fetchCss(url);
  const blocks = latinBlocks(css);
  if (!blocks.length) throw new Error(`No latin block for ${spec.family}`);
  if (spec.italic) {
    // Italic lives in its own axis request.
    const italicUrl = `https://fonts.googleapis.com/css2?family=${spec.query}:ital@1&display=swap`;
    blocks.push(...latinBlocks(await fetchCss(italicUrl)));
  }

  const files = [];
  for (const weight of spec.weights) {
    for (const style of spec.italic ? ['normal', 'italic'] : ['normal']) {
      const match = blocks.find(({ block }) => {
        const w = /font-weight:\s*(\d+)/.exec(block)?.[1];
        const s = /font-style:\s*(\w+)/.exec(block)?.[1];
        return Number(w) === weight && s === style;
      });
      if (!match) {
        console.warn(`skip ${spec.family} ${weight} ${style}`);
        continue;
      }
      const fontUrl = /url\((https:[^)]+)\)/.exec(match.block)?.[1];
      if (!fontUrl) throw new Error(`No url for ${spec.family} ${weight}`);
      const res = await fetch(fontUrl, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`Font ${res.status} ${fontUrl}`);
      const contentType = res.headers.get('content-type') ?? '';
      // Google sometimes serves extensionless /l/font?kit= URLs.
      const ext =
        /\.(woff2|woff|ttf)$/.exec(fontUrl)?.[1] ??
        (contentType.includes('woff2') ? 'woff2' : contentType.includes('woff') ? 'woff' : 'ttf');
      const buffer = Buffer.from(await res.arrayBuffer());
      const name = `${spec.key}-${weight}${style === 'italic' ? '-italic' : ''}.${ext}`;
      fs.writeFileSync(path.join(outDir, name), buffer);
      files.push({ name, weight, style });
      process.stdout.write(`${name} ${(buffer.length / 1024).toFixed(0)}KB\n`);
    }
  }

  const entries = files
    .map((f) => `    { path: '../fonts/${f.name}', weight: '${f.weight}', style: '${f.style}' },`)
    .join('\n');

  generated.push(
    `export const ${spec.key} = localFont({\n  src: [\n${entries}\n  ],\n  variable: '${spec.variable}',\n  display: 'swap',\n  preload: ${spec.key === 'fraunces' || spec.key === 'jakarta'},\n});`,
  );
}

const header = `import localFont from 'next/font/local';\n\n// Self-hosted latin subsets: no build-time request to Google Fonts.\n`;
fs.writeFileSync('src/lib/fonts.ts', `${header}${generated.join('\n\n')}\n`);
console.log('wrote src/lib/fonts.ts');
