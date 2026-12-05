/* 파비콘 원본(app/icon.svg)에서 크기별 아이콘을 만든다. 원본을 바꾸면 한 번 실행하고 결과를 커밋한다.
     node scripts/make-icons.mjs
   - app/favicon.ico      48·32·16px (검색엔진·옛 브라우저. 구글은 48의 배수 크기를 권장)
   - app/apple-icon.png   180px, 모서리 없이 (아이폰이 알아서 둥글린다)
   - public/icon-192.png, icon-512.png  웹 앱 매니페스트(app/manifest.ts)용
   app/ 아래 icon.svg, favicon.ico, apple-icon.png는 Next.js가 <link>를 알아서 붙인다 */
import { readFile, writeFile } from "node:fs/promises";

import sharp from "sharp";

const root = new URL("../", import.meta.url);
const svg = await readFile(new URL("app/icon.svg", root), "utf8");
const square = svg.replace('rx="14" fill="#34452f"', 'fill="#34452f"');

const png = (src, size) => sharp(Buffer.from(src), { density: 72 * (size / 64) * 2 }).resize(size, size).png().toBuffer();

/** ICO 파일: 머리말 + 크기별 목록 + PNG 그대로 (Vista 이후 모든 브라우저가 PNG가 든 ICO를 읽는다) */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size % 256, e);
    head.writeUInt8(size % 256, e + 1);
    head.writeUInt16LE(1, e + 4); // color planes
    head.writeUInt16LE(32, e + 6); // bits per pixel
    head.writeUInt32LE(data.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((im) => im.data)]);
}

const sizes = [48, 32, 16]; // 큰 것을 앞에: Next.js가 첫 그림 크기로 <link sizes>를 적는다
const icoImages = await Promise.all(sizes.map(async (size) => ({ size, data: await png(svg, size) })));
await writeFile(new URL("app/favicon.ico", root), ico(icoImages));
await writeFile(new URL("app/apple-icon.png", root), await png(square, 180));
for (const size of [192, 512]) await writeFile(new URL(`public/icon-${size}.png`, root), await png(svg, size));
console.log("icons written");
