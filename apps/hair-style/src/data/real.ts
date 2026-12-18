import { HAIR_ASSETS } from './assets';
import { HAIR3D } from './hair3d';

/** Kiểu có tóc thật để thử lên ảnh: ảnh tóc có sẵn trong gói hoặc mẫu 3D (tải khi dùng). */
export const hasRealHair = (id: string | null | undefined): boolean => !!id && (id in HAIR_ASSETS || id in HAIR3D);

export const has3D = (id: string | null | undefined): boolean => !!id && id in HAIR3D;

export const realHairCount = () => Object.keys(HAIR_ASSETS).length + Object.keys(HAIR3D).length;
