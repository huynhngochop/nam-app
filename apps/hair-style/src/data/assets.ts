/**
 * Mẫu tóc thật có trong gói. Tệp này do tools/hair-assets/check.mjs --write sinh ra: đừng sửa tay.
 * Thêm mẫu: xem tools/hair-assets/README.md.
 */
import type { HairMeta } from '../lib/warp';

export type HairAsset = { hair: number; thumb: number; meta: HairMeta };

export const HAIR_ASSETS: Record<string, HairAsset> = {};

export const hasRealHair = (id: string | null | undefined): boolean => !!id && id in HAIR_ASSETS;
