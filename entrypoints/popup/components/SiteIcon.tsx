import { useEffect, useMemo, useState } from 'react';
import { browser, storage } from '#imports';
import type { Preset } from '@/utils/types';

export type Icons = { pixels: boolean; generation: number; custom: Record<string, number> };
export const defaults: Icons = { pixels: false, generation: 0, custom: {} };

const motifs = [
  ['1100000011','1210000121','1221111221','1222222221','1211221121','1222332221','0122222210','0011111100'],
  ['0111101111','1322313221','1322313221','1333313331','1322313221','1333313331','1111211111','0000100000'],
  ['0001111000','0013332100','0123322211','0122221121','1122112210','1211222210','1101222100','0001111000'],
  ['0000110000','0111111110','1222222221','1133113311','1133113311','1222222221','0111111110','0011001100'],
  ['0011111100','0133212210','1333212221','1111111111','0123322210','0012322100','0001221000','0000110000'],
  ['0100000010','0010000100','0111111110','1123113211','1123113211','0111111110','0010000100','0110000110'],
  ['0000110000','0001331000','0013222100','1132222211','1122222211','0012222100','0001221000','0000110000'],
];
const colors = ['#52baff','#fa859e','#4ddcba','#ffc258','#b39aff','#81d474'];

function pixelArt(key: string, generation: number) {
  let hash = 0;
  for (const char of key) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  const seed = hash + generation;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  const palette = ['','#162344',colors[seed % colors.length]!, '#fff'];
  ctx.fillStyle = palette[2]! + '44';
  ctx.fillRect(0, 0, 16, 16);
  motifs[seed % motifs.length]!.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell === '0') return;
      ctx.fillStyle = palette[Number(cell)]!;
      ctx.fillRect(x + 3, y + 4, 1, 1);
    });
  });
  return canvas.toDataURL();
}

export function domain(pattern: string) {
  const host = pattern.split(/[/?#]/)[0]!;
  if (!host || /[*@\\]/.test(host)) return '';
  try { return new URL('https://' + host).hostname; } catch { return ''; }
}

export async function cacheIcon(url: string, source: string) {
  const page = new URL(url);
  if (!/^https?:$/.test(page.protocol)) return;
  const icon = new URL(source);
  if (icon.protocol !== 'data:' && icon.origin !== page.origin) return;
  const response = await fetch(source, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(3000) });
  const data = await response.blob();
  if (!response.ok || data.size > 256000 || !data.type.startsWith('image/')) return;
  const bitmap = await createImageBitmap(data, { resizeWidth: 32, resizeHeight: 32 });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, 32, 32);
  bitmap.close();
  await storage.setItem(`local:icon_${page.hostname}`, canvas.toDataURL());
}

export function SiteIcon({ preset, icons }: { preset: Preset; icons: Icons }) {
  const host = domain(preset.urlPattern);
  const custom = icons.custom[preset.id];
  const automatic = !!host && !icons.pixels && custom === undefined;
  const [image, setImage] = useState('');
  useEffect(() => {
    let active = true;
    setImage('');
    if (automatic) {
      void storage.getItem<string>(`local:icon_${host}`).then(cached => {
        if (!active) return;
        if (cached) setImage(cached);
        else if (import.meta.env.CHROME) {
          const endpoint = new URL(browser.runtime.getURL('/') + '_favicon/');
          endpoint.searchParams.set('pageUrl', 'https://' + host + '/');
          endpoint.searchParams.set('size', '32');
          setImage(endpoint.href);
        }
      });
    }
    return () => { active = false; };
  }, [host, automatic, icons]);
  const generation = custom ?? icons.generation;
  const fallback = useMemo(() => pixelArt(host || preset.id, generation), [host, preset.id, generation]);
  const source = automatic && image;
  return <img alt="" className={source ? 'site-icon' : 'site-icon pixel'}
    src={source || fallback}
    onError={() => setImage('')} />;
}
