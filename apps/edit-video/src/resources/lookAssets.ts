/**
 * Nạp file LUT của bộ lọc phim (expo-asset): chỉ copy ra máy khi người dùng chọn, không nạp lúc mở app.
 * Danh sách và tên ở `looks.ts` (file thuần).
 */
import { Asset } from 'expo-asset';
import type { Project } from '../engine/types';
import { lookIdFromUri } from './looks';

const FILES: Record<string, number> = {
  'film-200': require('../../assets/luts/film-200.png'),
  'film-400': require('../../assets/luts/film-400.png'),
  'film-portra': require('../../assets/luts/film-portra.png'),
  'film-gold': require('../../assets/luts/film-gold.png'),
  'film-superia': require('../../assets/luts/film-superia.png'),
  'film-slide': require('../../assets/luts/film-slide.png'),
  'film-expired': require('../../assets/luts/film-expired.png'),
  'retro-70s': require('../../assets/luts/retro-70s.png'),
  'retro-80s': require('../../assets/luts/retro-80s.png'),
  'retro-polaroid': require('../../assets/luts/retro-polaroid.png'),
  'retro-sepia': require('../../assets/luts/retro-sepia.png'),
  'retro-faded': require('../../assets/luts/retro-faded.png'),
  'retro-cross': require('../../assets/luts/retro-cross.png'),
  'retro-lomo': require('../../assets/luts/retro-lomo.png'),
  'cine-teal': require('../../assets/luts/cine-teal.png'),
  'cine-blockbuster': require('../../assets/luts/cine-blockbuster.png'),
  'cine-bleach': require('../../assets/luts/cine-bleach.png'),
  'cine-noir-color': require('../../assets/luts/cine-noir-color.png'),
  'cine-matrix': require('../../assets/luts/cine-matrix.png'),
  'cine-dune': require('../../assets/luts/cine-dune.png'),
  'cine-indie': require('../../assets/luts/cine-indie.png'),
  'warm-sunset': require('../../assets/luts/warm-sunset.png'),
  'warm-golden': require('../../assets/luts/warm-golden.png'),
  'warm-autumn': require('../../assets/luts/warm-autumn.png'),
  'warm-honey': require('../../assets/luts/warm-honey.png'),
  'warm-peach': require('../../assets/luts/warm-peach.png'),
  'warm-cafe': require('../../assets/luts/warm-cafe.png'),
  'cool-winter': require('../../assets/luts/cool-winter.png'),
  'cool-ocean': require('../../assets/luts/cool-ocean.png'),
  'cool-night': require('../../assets/luts/cool-night.png'),
  'cool-mint': require('../../assets/luts/cool-mint.png'),
  'cool-steel': require('../../assets/luts/cool-steel.png'),
  'cool-neon': require('../../assets/luts/cool-neon.png'),
  'bw-classic': require('../../assets/luts/bw-classic.png'),
  'bw-high': require('../../assets/luts/bw-high.png'),
  'bw-soft': require('../../assets/luts/bw-soft.png'),
  'bw-red': require('../../assets/luts/bw-red.png'),
  'bw-selenium': require('../../assets/luts/bw-selenium.png'),
  'bw-cyan': require('../../assets/luts/bw-cyan.png'),
  'bw-film': require('../../assets/luts/bw-film.png'),
};

const ready = new Map<string, string>();
let hashes: Record<string, string> | null = null;

/** Mã → hash của tài sản (để nhận lại bộ lọc từ URI đã lưu ở phiên trước). */
export function lookHashes(): Record<string, string> {
  if (hashes) return hashes;
  const out: Record<string, string> = {};
  for (const [id, mod] of Object.entries(FILES)) {
    try {
      const h = Asset.fromModule(mod).hash;
      if (h) out[id] = h;
    } catch {
      // bỏ qua
    }
  }
  hashes = out;
  return out;
}

/** Copy LUT ra máy (lần sau lấy lại ngay) và trả về URI file cho `Filter.lut`. Lỗi thì undefined. */
export async function prepareLook(id: string): Promise<string | undefined> {
  const done = ready.get(id);
  if (done) return done;
  const mod = FILES[id];
  if (mod === undefined) return undefined;
  try {
    const a = Asset.fromModule(mod);
    await a.downloadAsync();
    if (a.localUri) ready.set(id, a.localUri);
    return a.localUri ?? undefined;
  } catch {
    return undefined;
  }
}

/** Mã bộ lọc phim đang dùng của một Filter.lut. */
export function lookIdOf(uri: string | undefined): string | undefined {
  return lookIdFromUri(uri, lookHashes());
}

/**
 * Mở lại dự án: copy lại các LUT dự án đang dùng (máy có thể đã dọn bộ nhớ đệm). Đường dẫn của expo-asset cố định theo
 * hash nên URI trong dự án vẫn đúng sau khi copy lại.
 */
export async function ensureProjectLooks(p: Project): Promise<void> {
  const uris = new Set<string>();
  if (p.filter?.lut) uris.add(p.filter.lut);
  for (const c of p.main) if (c.filter?.lut) uris.add(c.filter.lut);
  for (const o of p.overlays ?? []) if (o.type === 'video' && o.filter?.lut) uris.add(o.filter.lut);
  await Promise.all([...uris].map((u) => lookIdOf(u)).map((id) => (id ? prepareLook(id) : undefined)));
}
