import { HAIR3D } from './hair3d';

/** Kiểu có mẫu 3D (mọi kiểu trong styles.ts đều có; mã lạ từ dữ liệu cũ thì không). */
export const hasRealHair = (id: string | null | undefined): boolean => !!id && id in HAIR3D;

export const has3D = hasRealHair;

export const realHairCount = () => Object.keys(HAIR3D).length;
