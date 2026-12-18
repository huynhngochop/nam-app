/**
 * Ảnh kiểu tóc thật đã có trong gói (tạo bằng AI rồi chỉnh tay, quy trình ở tools/hair-assets/README.md).
 * Mỗi kiểu: lớp trước, lớp sau (không bắt buộc) là webp nền trong trên khung 1000×1000, và 6 điểm neo trên khung đó.
 * Chưa có ảnh nào: mọi kiểu đang dùng hình tạm (silhouettes.ts). Thêm ảnh thì thêm một dòng ở đây và đặt asset '1'
 * cho kiểu đó trong styles.ts; `npm run check-assets -w @nam/hair-style` kiểm cỡ tệp và điểm neo.
 *
 * Ví dụ:
 *   m01: { front: require('../../assets/hair/m01/front.webp'), back: require('../../assets/hair/m01/back.webp'),
 *          anchors: require('../../assets/hair/m01/anchors.json') },
 */
import type { Pt } from '../lib/face';

export type HairAsset = { front: number; back?: number; anchors: Pt[] };

export const HAIR_ASSETS: Record<string, HairAsset> = {};
