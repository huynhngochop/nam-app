/**
 * Chạy quét: mọi nguồn song song, báo tiến độ và kết quả dần dần cho màn hình.
 * Phần thuần ở src/lib/scan.ts (mạng) và src/lib/nearby.ts (camera chưa vào Wi‑Fi).
 */
import { base64, fromBase64, fromUtf8, utf8, randomBytes, hex } from './lib/hash';
import { hostOf, httpFetch, isPrivateIp } from './lib/net';
import { nearbyCams, type NearbyCam } from './lib/nearby';
import {
  brandFromWeb,
  dahuaProbe,
  looksLikeCamera,
  MDNS_TYPES,
  mergeScan,
  parseDahua,
  parseMdns,
  parseSadp,
  parseSsdp,
  parseUpnpDescription,
  parseXm,
  sadpProbe,
  SCAN_PORTS,
  SSDP_SEARCH,
  xmProbe,
  type ScanDevice,
} from './lib/scan';
import { camkit, camkitAvailable } from './native/camkit';
import { mergeFound, parseProbeMatch, subnetHosts, type Found } from './onvif/discovery';

export type ScanStep = 'onvif' | 'brands' | 'upnp' | 'ports' | 'web';
export const STEP_LABEL: Record<ScanStep, string> = {
  onvif: 'Chuẩn ONVIF',
  brands: 'Giao thức hãng (Hikvision, Dahua, XMeye)',
  upnp: 'UPnP và Bonjour',
  ports: 'Cổng video RTSP',
  web: 'Nhận diện hãng',
};

function uuid() {
  const h = hex(randomBytes(16));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const fromFound = (f: Found): Partial<ScanDevice> => ({
  ip: f.ip,
  brand: f.brand,
  name: f.name,
  model: f.hardware,
  xaddr: f.xaddr,
  ports: [],
  sources: ['onvif'],
});

async function upnp(replies: { ip: string; data: string }[]): Promise<Partial<ScanDevice>[]> {
  const locs = new Map<string, { url: string; hints: string }>();
  for (const r of replies) {
    const s = parseSsdp(fromUtf8(fromBase64(r.data)));
    // Chỉ đọc mô tả nằm trên chính máy trả lời, trong mạng nhà.
    if (!s?.location || !isPrivateIp(r.ip) || hostOf(s.location) !== r.ip || locs.has(r.ip)) continue;
    locs.set(r.ip, { url: s.location, hints: `${s.server ?? ''} ${s.st ?? ''} ${s.usn ?? ''}` });
  }
  const out: Partial<ScanDevice>[] = [];
  await Promise.all(
    [...locs.entries()].slice(0, 24).map(async ([ip, l]) => {
      try {
        const res = await httpFetch(l.url, { timeoutMs: 1800 });
        const d = parseUpnpDescription(await res.text(), ip, l.hints);
        if (d) out.push(d);
      } catch {
        // thiết bị không trả mô tả
      }
    }),
  );
  return out;
}

async function fingerprint(ip: string, port: number): Promise<Partial<ScanDevice> | null> {
  try {
    const res = await httpFetch(`http://${ip}${port === 80 ? '' : `:${port}`}/`, { timeoutMs: 1500 });
    const html = (await res.text()).slice(0, 4000);
    const w = brandFromWeb(res.headers.get('server'), html);
    return w.camera ? { ip, brand: w.brand, httpPort: port, ports: [port], sources: ['web'] } : null;
  } catch {
    return null;
  }
}

/**
 * Quét mạng nội bộ đầy đủ. onUpdate gọi mỗi khi có thêm máy (danh sách đã gộp) hoặc xong một bước.
 * Không có module native (web, Expo Go) thì trả rỗng ngay.
 */
export async function scanNetwork(onUpdate: (devices: ScanDevice[], done: ScanStep[]) => void): Promise<ScanDevice[]> {
  if (!camkitAvailable) return [];
  const parts: Partial<ScanDevice>[] = [];
  const done: ScanStep[] = [];
  const push = (xs: (Partial<ScanDevice> | null | undefined)[], step?: ScanStep) => {
    for (const x of xs) if (x) parts.push(x);
    if (step) done.push(step);
    onUpdate(mergeScan(parts), [...done]);
  };

  const net = await camkit.localNetwork();
  const hosts = subnetHosts(net.ip, net.prefix);

  const onvif = camkit
    .discover(3500)
    .then((r) =>
      push(
        mergeFound(r.map((x) => parseProbeMatch(x.ip, x.xml)).filter((x): x is Found => !!x)).map(fromFound),
        'onvif',
      ),
    )
    .catch(() => push([], 'onvif'));

  const brands = camkit
    .udpProbe(
      [
        { dest: '239.255.255.250', port: 37020, data: base64(utf8(sadpProbe(uuid()))) },
        { dest: '255.255.255.255', port: 37810, data: base64(dahuaProbe()) },
        { dest: '239.255.255.251', port: 37810, data: base64(dahuaProbe()) },
        { dest: '255.255.255.255', port: 34569, data: base64(xmProbe()) },
      ],
      3000,
    )
    .then((rs) =>
      push(
        rs.map((r) => {
          const b = fromBase64(r.data);
          if (r.port === 37020) return parseSadp(fromUtf8(b));
          if (r.port === 37810) return parseDahua(b, r.ip);
          return parseXm(b, r.ip);
        }),
        'brands',
      ),
    );

  const upnpStep = Promise.all([
    camkit.udpProbe([{ dest: '239.255.255.250', port: 1900, data: base64(utf8(SSDP_SEARCH)) }], 3000).then(upnp),
    camkit.mdns(MDNS_TYPES, 3500).then((ss) => ss.map(parseMdns)),
  ]).then(([a, b]) => push([...a, ...b], 'upnp'));

  const ports = camkit.scanPorts(hosts, SCAN_PORTS, 350).then(async (open) => {
    const byHost = new Map<string, number[]>();
    for (const o of open) byHost.set(o.host, [...(byHost.get(o.host) ?? []), o.port]);
    const xs: Partial<ScanDevice>[] = [];
    const webOnly: string[] = [];
    for (const [ip, ps] of byHost) {
      if (looksLikeCamera(ps)) xs.push({ ip, brand: 'generic', ports: ps, sources: ['port'] });
      else if (ps.includes(80)) webOnly.push(ip);
    }
    push(xs, 'ports');
    // Máy chỉ mở cổng web: hỏi trang chủ xem có phải camera không (router, TV… bị bỏ).
    // Máy đã có cổng camera mà chưa rõ hãng cũng hỏi để biết hãng.
    const unknown = mergeScan(parts)
      .filter((d) => d.brand === 'generic' && d.ports.includes(80))
      .map((d) => d.ip);
    const ask = [...new Set([...unknown, ...webOnly])].slice(0, 40);
    const web = await Promise.all(ask.map((ip) => fingerprint(ip, 80)));
    push(web, 'web');
  });

  await Promise.all([
    onvif,
    brands.catch(() => push([], 'brands')),
    upnpStep.catch(() => push([], 'upnp')),
    ports.catch(() => push([], 'ports')),
  ]);
  if (!done.includes('web')) push([], 'web');
  return mergeScan(parts);
}

/** Tìm camera chưa vào Wi‑Fi (xin quyền trước). null = người dùng không cho quyền. */
export async function scanNearby(): Promise<{ cams: NearbyCam[]; wifi: boolean; bluetooth: boolean } | null> {
  if (!camkitAvailable) return { cams: [], wifi: false, bluetooth: false };
  if (!(await camkit.requestNearby())) return null;
  const st = await camkit.nearbyState();
  const [wifi, ble] = await Promise.all([
    st.wifi ? camkit.wifiScan(4000) : Promise.resolve([]),
    st.bluetooth ? camkit.bleScan(6000) : Promise.resolve([]),
  ]);
  return { cams: nearbyCams(wifi, ble), ...st };
}
