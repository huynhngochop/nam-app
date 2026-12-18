/**
 * Mẫu tóc 3D thật (gói MakeHuman, giấy phép CC0 hoặc CC BY). Tệp do tools/hair-assets/pack3d.py sinh: đừng sửa tay.
 * Tệp mesh, texture và ảnh mặt trước tải theo từng kiểu từ HAIR3D_BASE (src/hair3d.ts); ảnh nhỏ nằm sẵn trong app.
 */
import type { HairMeta } from '../lib/warp';

export type Hair3DFile = 'mesh' | 'tex' | 'front';
export type Hair3D = {
  id: string;
  /** Khoá kiểu trong gói gốc. */
  src: string;
  author: string;
  license: 'CC0-1.0' | 'CC-BY';
  page: string;
  /** Độ sáng trung bình của tóc trên ảnh mặt trước. */
  hairLum: number;
  bytes: Record<Hair3DFile, number>;
  thumb: number;
};

export const HAIR3D_VERSION = 'v1';
export const HAIR3D_BASE = 'https://raw.githubusercontent.com/huynhngochop/nam-app/2aa92f16dade620943e636de1acac0e9b7f92702/apps/hair-style/hair3d/v1/';

/** Viền mặt, mắt và màu da của đầu mẫu trên ảnh mặt trước (giống nhau cho mọi kiểu). */
export const FRONT_META: Omit<HairMeta, 'hairLum'> = {"w":480,"h":600,"oval":[[240.0,160.2],[250.8,160.9],[261.4,163.2],[271.4,166.9],[280.7,171.9],[289.0,178.2],[296.0,185.5],[301.7,193.8],[305.9,202.7],[308.4,212.1],[309.3,221.7],[311.7,239.1],[312.7,256.4],[310.9,273.7],[305.9,291.1],[302.4,308.4],[296.1,325.7],[282.9,343.1],[240.0,360.4],[197.1,343.1],[183.9,325.7],[177.6,308.4],[174.1,291.1],[169.1,273.7],[167.3,256.4],[168.3,239.1],[170.7,221.7],[171.6,212.1],[174.1,202.7],[178.3,193.8],[184.0,185.5],[191.0,178.2],[199.3,171.9],[208.6,166.9],[218.6,163.2],[229.2,160.9]],"eyes":[[207.9,242.6],[272.1,242.6]],"skin":[192,152,129]};

export const HAIR3D: Record<string, Hair3D> = {
  m31: { id: 'm31', src: 'short01', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.097, bytes: { mesh: 54794, tex: 101102, front: 5004 }, thumb: require('../../assets/hair3d/m31.webp') },
  m32: { id: 'm32', src: 'short02', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.133, bytes: { mesh: 40088, tex: 33142, front: 4726 }, thumb: require('../../assets/hair3d/m32.webp') },
  m33: { id: 'm33', src: 'short04', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.115, bytes: { mesh: 16564, tex: 63260, front: 5054 }, thumb: require('../../assets/hair3d/m33.webp') },
  m34: { id: 'm34', src: 'elvs_maxwell_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.072, bytes: { mesh: 18859, tex: 38628, front: 4838 }, thumb: require('../../assets/hair3d/m34.webp') },
  m35: { id: 'm35', src: 'afro01', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.075, bytes: { mesh: 29169, tex: 89248, front: 6696 }, thumb: require('../../assets/hair3d/m35.webp') },
  m36: { id: 'm36', src: 'elvs_grump_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.192, bytes: { mesh: 130278, tex: 88116, front: 6808 }, thumb: require('../../assets/hair3d/m36.webp') },
  f31: { id: 'f31', src: 'bob01', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.1, bytes: { mesh: 103739, tex: 51584, front: 7072 }, thumb: require('../../assets/hair3d/f31.webp') },
  f32: { id: 'f32', src: 'bob02', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.211, bytes: { mesh: 31849, tex: 61146, front: 8684 }, thumb: require('../../assets/hair3d/f32.webp') },
  f33: { id: 'f33', src: 'braid01', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.087, bytes: { mesh: 82020, tex: 12886, front: 7970 }, thumb: require('../../assets/hair3d/f33.webp') },
  f34: { id: 'f34', src: 'long01', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.092, bytes: { mesh: 57669, tex: 33470, front: 9714 }, thumb: require('../../assets/hair3d/f34.webp') },
  f35: { id: 'f35', src: 'ponytail01', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.139, bytes: { mesh: 70957, tex: 89026, front: 4496 }, thumb: require('../../assets/hair3d/f35.webp') },
  f36: { id: 'f36', src: 'short03', author: 'MakeHuman team', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html', hairLum: 0.129, bytes: { mesh: 21218, tex: 32588, front: 4712 }, thumb: require('../../assets/hair3d/f36.webp') },
  f37: { id: 'f37', src: 'toigo_blunt_bob', author: 'MRT', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair01.html', hairLum: 0.183, bytes: { mesh: 30771, tex: 90110, front: 9018 }, thumb: require('../../assets/hair3d/f37.webp') },
  f38: { id: 'f38', src: 'toigo_blunt_bob_with_bangs', author: 'MRT', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair01.html', hairLum: 0.121, bytes: { mesh: 51148, tex: 70740, front: 7584 }, thumb: require('../../assets/hair3d/f38.webp') },
  f39: { id: 'f39', src: 'toigo_curled_under_bob', author: 'MRT', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair01.html', hairLum: 0.141, bytes: { mesh: 27652, tex: 86810, front: 7472 }, thumb: require('../../assets/hair3d/f39.webp') },
  f40: { id: 'f40', src: 'toigo_curled_under_bob_with_bangs', author: 'MRT', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair01.html', hairLum: 0.156, bytes: { mesh: 48797, tex: 95284, front: 8122 }, thumb: require('../../assets/hair3d/f40.webp') },
  f41: { id: 'f41', src: 'toigo_inverted_bob', author: 'MRT', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair01.html', hairLum: 0.222, bytes: { mesh: 30815, tex: 62928, front: 8596 }, thumb: require('../../assets/hair3d/f41.webp') },
  f42: { id: 'f42', src: 'toigo_inverted_bob_with_bangs', author: 'MRT', license: 'CC0-1.0', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair01.html', hairLum: 0.093, bytes: { mesh: 50082, tex: 35572, front: 8192 }, thumb: require('../../assets/hair3d/f42.webp') },
  f43: { id: 'f43', src: 'elvs_reverse_french_braid_bun', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair01.html', hairLum: 0.088, bytes: { mesh: 99535, tex: 19164, front: 7646 }, thumb: require('../../assets/hair3d/f43.webp') },
  f44: { id: 'f44', src: 'elvs_50s_updo', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.177, bytes: { mesh: 40882, tex: 54768, front: 6652 }, thumb: require('../../assets/hair3d/f44.webp') },
  f45: { id: 'f45', src: 'elvs_adrienne_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.192, bytes: { mesh: 129630, tex: 100508, front: 22882 }, thumb: require('../../assets/hair3d/f45.webp') },
  f46: { id: 'f46', src: 'elvs_ashley_may_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.17, bytes: { mesh: 109751, tex: 99858, front: 15904 }, thumb: require('../../assets/hair3d/f46.webp') },
  f47: { id: 'f47', src: 'elvs_braid_bun', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.212, bytes: { mesh: 220764, tex: 62300, front: 6806 }, thumb: require('../../assets/hair3d/f47.webp') },
  f48: { id: 'f48', src: 'elvs_daisy_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.195, bytes: { mesh: 94686, tex: 90458, front: 17570 }, thumb: require('../../assets/hair3d/f48.webp') },
  f49: { id: 'f49', src: 'elvs_hazel_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.194, bytes: { mesh: 68366, tex: 60702, front: 22696 }, thumb: require('../../assets/hair3d/f49.webp') },
  f50: { id: 'f50', src: 'elvs_inverted_curly_bob', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.178, bytes: { mesh: 33058, tex: 37166, front: 19442 }, thumb: require('../../assets/hair3d/f50.webp') },
  f51: { id: 'f51', src: 'elvs_katherine_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.175, bytes: { mesh: 68424, tex: 47772, front: 11756 }, thumb: require('../../assets/hair3d/f51.webp') },
  f52: { id: 'f52', src: 'elvs_keylth_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.158, bytes: { mesh: 63035, tex: 48986, front: 9456 }, thumb: require('../../assets/hair3d/f52.webp') },
  f53: { id: 'f53', src: 'elvs_lady_hippy_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.196, bytes: { mesh: 73467, tex: 79878, front: 15148 }, thumb: require('../../assets/hair3d/f53.webp') },
  f54: { id: 'f54', src: 'elvs_lara_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.096, bytes: { mesh: 253264, tex: 68808, front: 8662 }, thumb: require('../../assets/hair3d/f54.webp') },
  f55: { id: 'f55', src: 'elvs_short_daisy_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.157, bytes: { mesh: 52016, tex: 90458, front: 11406 }, thumb: require('../../assets/hair3d/f55.webp') },
  f56: { id: 'f56', src: 'elvs_that_80s_babe_hair', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.103, bytes: { mesh: 82075, tex: 50724, front: 13768 }, thumb: require('../../assets/hair3d/f56.webp') },
  f57: { id: 'f57', src: 'elvs_wavy_bob', author: 'Elvaerwyn', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair02.html', hairLum: 0.091, bytes: { mesh: 49045, tex: 14838, front: 7482 }, thumb: require('../../assets/hair3d/f57.webp') },
  f58: { id: 'f58', src: 'o4saken_chinesebob01', author: 'O4saken', license: 'CC-BY', page: 'https://static.makehumancommunity.org/assets/assetpacks/hair03.html', hairLum: 0.093, bytes: { mesh: 153681, tex: 58466, front: 13972 }, thumb: require('../../assets/hair3d/f58.webp') },
};
