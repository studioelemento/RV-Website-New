// Visible artwork bounds measured from source pixels. Original files are unchanged.
const frames: Record<string, { w: number; h: number; x: number; y: number; bw: number; bh: number }> = {
  "/clients/evm-source.jpg": { w: 1000, h: 476, x: 50, y: 78, bw: 905, bh: 358 },
  "/clients/family-plastics-source.png": { w: 1633, h: 1367, x: 170, y: 77, bw: 1352, bh: 1203 },
  "/clients/integrated-child-development-scheme.jpeg": { w: 217, h: 232, x: 27, y: 18, bw: 161, bh: 190 },
  "/clients/isro.png": { w: 800, h: 773, x: 6, y: 10, bw: 785, bh: 750 },
  "/clients/kseb.png": { w: 500, h: 500, x: 61, y: 61, bw: 362, bh: 362 },
  "/clients/ministry-of-women-and-child-development.jpg": { w: 404, h: 316, x: 108, y: 47, bw: 180, bh: 186 },
};

export function clientLogoFrame(src: string) {
  const f = frames[src];
  if (!f) return null;
  return {
    intrinsic: { width: f.w, height: f.h },
    box: { aspectRatio: `${f.bw} / ${f.bh}`, width: `min(84%, ${94 * f.bw / f.bh}px)` },
    image: { position: "absolute" as const, width: `${f.w / f.bw * 100}%`, height: `${f.h / f.bh * 100}%`, left: `${-f.x / f.bw * 100}%`, top: `${-f.y / f.bh * 100}%` },
  };
}
