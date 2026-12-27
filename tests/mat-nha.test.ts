import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import {
  base64,
  fromBase64,
  fromUtf8,
  hex,
  hmacSha256,
  md5,
  md5Hex,
  sha1,
  sha256,
  utf8,
} from '../apps/mat-nha/src/lib/hash';
import { attr, blocks, fault, text } from '../apps/mat-nha/src/lib/xml';
import {
  credentialsIn,
  digestHeader,
  parseChallenge,
  replaceHost,
  stripCredentials,
  withCredentials,
} from '../apps/mat-nha/src/lib/net';
import { parseSystemTime, securityHeader } from '../apps/mat-nha/src/onvif/soap';
import {
  classify,
  groupBySource,
  parseCapabilities,
  parseNotifications,
  parsePresets,
  parseProfiles,
  pickProfiles,
} from '../apps/mat-nha/src/onvif/client';
import { mergeFound, parseProbeMatch, subnetHosts } from '../apps/mat-nha/src/onvif/discovery';
import { BRANDS, brandOf, capsFor, dahuaTime, guessBrand, hikTime } from '../apps/mat-nha/src/brands';
import { rtspDraft, urlDraft } from '../apps/mat-nha/src/connectors/onvif';
import { backoffMs, decoderBudget, liveTiles, qualityFor } from '../apps/mat-nha/src/grid';
import { applyAsk, parseAsk } from '../apps/mat-nha/src/lib/ask';
import { buildDigest, lastNight } from '../apps/mat-nha/src/lib/digest';
import { securityReport, weakPassword } from '../apps/mat-nha/src/lib/security';
import { normalizeCode, open, seal, shareIdOf } from '../apps/mat-nha/src/lib/seal';
import { allowedTargets, relayRoom, rtspHostPort, sameSubnet, toLocalTunnel } from '../apps/mat-nha/src/lib/relay';
import { imouSign, tuyaSign, tuyaStringToSign } from '../apps/mat-nha/src/lib/sign';
import { mergeEvent, MERGE_MS } from '../apps/mat-nha/src/events';
import type { Camera, CamEvent } from '../apps/mat-nha/src/types';

const node = (alg: string, s: string | Buffer) => createHash(alg).update(s).digest('hex');

test('mat-nha: SHA-1, MD5, SHA-256, HMAC khớp với node:crypto', () => {
  for (const s of ['', 'abc', 'Mắt Nhà 📷', 'a'.repeat(55), 'b'.repeat(56), 'c'.repeat(64), 'd'.repeat(1000)]) {
    assert.equal(hex(sha1(utf8(s))), node('sha1', s), `sha1 ${s.length}`);
    assert.equal(hex(md5(utf8(s))), node('md5', s), `md5 ${s.length}`);
    assert.equal(hex(sha256(utf8(s))), node('sha256', s), `sha256 ${s.length}`);
    assert.equal(
      hex(hmacSha256(utf8('khoá bí mật'), utf8(s))),
      createHmac('sha256', 'khoá bí mật').update(s).digest('hex'),
    );
  }
  const long = 'k'.repeat(100);
  assert.equal(hex(hmacSha256(utf8(long), utf8('x'))), createHmac('sha256', long).update('x').digest('hex'));
});

test('mat-nha: base64 và UTF-8 hai chiều', () => {
  for (const s of ['', 'a', 'ab', 'abc', 'Đà Nẵng ✓ 🚗']) {
    assert.equal(base64(utf8(s)), Buffer.from(s).toString('base64'));
    assert.equal(fromUtf8(fromBase64(base64(utf8(s)))), s);
  }
});

test('mat-nha: chữ ký WS-Security đúng công thức ONVIF', () => {
  const nonce = Buffer.from('0123456789abcdef');
  const created = '2026-12-18T00:00:00Z';
  const h = securityHeader({ user: 'admin', pass: 'p@ss<1>' }, created, new Uint8Array(nonce));
  const want = createHash('sha1')
    .update(Buffer.concat([nonce, Buffer.from(created), Buffer.from('p@ss<1>')]))
    .digest('base64');
  assert.ok(h.includes(`>${want}</wsse:Password>`));
  assert.ok(h.includes(`>${nonce.toString('base64')}</wsse:Nonce>`));
});

test('mat-nha: HTTP Digest theo ví dụ RFC 2617', () => {
  const ch = parseChallenge(
    'Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41"',
  );
  const h = digestHeader(
    'GET',
    '/dir/index.html',
    { user: 'Mufasa', pass: 'Circle Of Life' },
    ch,
    '00000001',
    '0a4f113b',
  );
  assert.ok(h.includes('response="6629fae49393a05397450978507c4ef1"'), h);
  assert.ok(h.includes('qop=auth'));
});

test('mat-nha: ghép, tách, ẩn tài khoản trong URL', () => {
  assert.equal(
    withCredentials('rtsp://10.0.0.5:554/a', { user: 'ad min', pass: 'p@ss:/' }),
    'rtsp://ad%20min:p%40ss%3A%2F@10.0.0.5:554/a',
  );
  assert.equal(stripCredentials('rtsp://u:p@10.0.0.5/x'), 'rtsp://10.0.0.5/x');
  assert.deepEqual(credentialsIn('rtsp://admin:abc%40123@1.2.3.4/x'), { user: 'admin', pass: 'abc@123' });
  assert.equal(replaceHost('rtsp://192.168.0.200:554/ch1', '192.168.1.64'), 'rtsp://192.168.1.64:554/ch1');
});

test('mat-nha: đọc XML ONVIF (profile, năng lực, preset, giờ, lỗi)', () => {
  const profiles = `<trt:GetProfilesResponse>
    <trt:Profiles token="Profile_1" fixed="true"><tt:Name>mainStream</tt:Name>
      <tt:VideoSourceConfiguration token="V1"><tt:SourceToken>VideoSource_1</tt:SourceToken></tt:VideoSourceConfiguration>
      <tt:VideoEncoderConfiguration token="E1"><tt:Encoding>H264</tt:Encoding><tt:Resolution><tt:Width>2560</tt:Width><tt:Height>1440</tt:Height></tt:Resolution>
      <tt:RateControl><tt:FrameRateLimit>25</tt:FrameRateLimit></tt:RateControl></tt:VideoEncoderConfiguration>
      <tt:PTZConfiguration token="PTZ"><tt:Name>PTZ</tt:Name></tt:PTZConfiguration></trt:Profiles>
    <trt:Profiles token="Profile_2"><tt:Name>subStream</tt:Name>
      <tt:VideoSourceConfiguration token="V1"><tt:SourceToken>VideoSource_1</tt:SourceToken></tt:VideoSourceConfiguration>
      <tt:VideoEncoderConfiguration><tt:Encoding>H264</tt:Encoding><tt:Resolution><tt:Width>640</tt:Width><tt:Height>360</tt:Height></tt:Resolution></tt:VideoEncoderConfiguration></trt:Profiles>
    <trt:Profiles token="Profile_3"><tt:Name>ch2</tt:Name>
      <tt:VideoSourceConfiguration token="V2"><tt:SourceToken>VideoSource_2</tt:SourceToken></tt:VideoSourceConfiguration>
      <tt:VideoEncoderConfiguration><tt:Encoding>H265</tt:Encoding><tt:Resolution><tt:Width>1920</tt:Width><tt:Height>1080</tt:Height></tt:Resolution></tt:VideoEncoderConfiguration></trt:Profiles>
  </trt:GetProfilesResponse>`;
  const list = parseProfiles(profiles);
  assert.equal(list.length, 3);
  assert.deepEqual(
    {
      token: list[0].token,
      w: list[0].width,
      h: list[0].height,
      ptz: list[0].ptz,
      fps: list[0].fps,
      src: list[0].source,
    },
    { token: 'Profile_1', w: 2560, h: 1440, ptz: true, fps: 25, src: 'VideoSource_1' },
  );
  const groups = groupBySource(list);
  assert.equal(groups.length, 2, 'đầu ghi 2 kênh');
  const pick = pickProfiles(groups[0]);
  assert.equal(pick.main?.token, 'Profile_1');
  assert.equal(pick.sub?.token, 'Profile_2');
  assert.equal(pickProfiles(groups[1]).sub?.token, 'Profile_3', 'chỉ một profile thì luồng phụ = luồng chính');

  const caps = parseCapabilities(`<tds:GetCapabilitiesResponse><tds:Capabilities>
    <tt:Events><tt:XAddr>http://192.168.1.64/onvif/Events</tt:XAddr></tt:Events>
    <tt:Media><tt:XAddr>http://192.168.1.64/onvif/Media</tt:XAddr></tt:Media>
    <tt:PTZ><tt:XAddr>http://192.168.1.64/onvif/PTZ</tt:XAddr></tt:PTZ>
    <tt:Extension><tt:Replay><tt:XAddr>http://192.168.1.64/onvif/Replay</tt:XAddr></tt:Replay></tt:Extension>
  </tds:Capabilities></tds:GetCapabilitiesResponse>`);
  assert.equal(caps.media, 'http://192.168.1.64/onvif/Media');
  assert.equal(caps.ptz, 'http://192.168.1.64/onvif/PTZ');
  assert.equal(caps.events, 'http://192.168.1.64/onvif/Events');
  assert.equal(caps.replay, 'http://192.168.1.64/onvif/Replay');

  assert.deepEqual(
    parsePresets('<tptz:Preset token="1"><tt:Name>Cổng &amp; sân</tt:Name></tptz:Preset><tptz:Preset token="2"/>'),
    [
      { token: '1', name: 'Cổng & sân' },
      { token: '2', name: '' },
    ],
  );

  const t = parseSystemTime(
    '<tt:UTCDateTime><tt:Time><tt:Hour>6</tt:Hour><tt:Minute>52</tt:Minute><tt:Second>0</tt:Second></tt:Time><tt:Date><tt:Year>2026</tt:Year><tt:Month>12</tt:Month><tt:Day>18</tt:Day></tt:Date></tt:UTCDateTime>',
  );
  assert.equal(t?.toISOString(), '2026-12-18T06:52:00.000Z');

  const f = fault(
    '<s:Fault><s:Code><s:Value>s:Sender</s:Value><s:Subcode><s:Value>ter:NotAuthorized</s:Value></s:Subcode></s:Code><s:Reason><s:Text xml:lang="en">Sender not Authorized</s:Text></s:Reason></s:Fault>',
  );
  assert.deepEqual(f, { code: 'NotAuthorized', reason: 'Sender not Authorized' });
  assert.equal(text('<a:X>1 &lt; 2</a:X>', 'X'), '1 < 2');
  assert.equal(attr(' token="a&quot;b"', 'token'), 'a"b');
  assert.equal(blocks('<x:A><x:A>in</x:A></x:A><x:A>2</x:A>', 'A').length, 2, 'thẻ lồng cùng tên');
});

test('mat-nha: sự kiện ONVIF (PullMessages) → loại sự kiện', () => {
  const xml = `<tev:PullMessagesResponse>
    <wsnt:NotificationMessage><wsnt:Topic Dialect="x">tns1:RuleEngine/CellMotionDetector/Motion</wsnt:Topic>
      <wsnt:Message><tt:Message UtcTime="2026-12-18T06:52:10Z" PropertyOperation="Changed">
        <tt:Source><tt:SimpleItem Name="VideoSourceConfigurationToken" Value="V1"/></tt:Source>
        <tt:Data><tt:SimpleItem Name="IsMotion" Value="true"/></tt:Data></tt:Message></wsnt:Message></wsnt:NotificationMessage>
    <wsnt:NotificationMessage><wsnt:Topic>tns1:RuleEngine/MyRuleDetector/PeopleDetect</wsnt:Topic>
      <wsnt:Message><tt:Message UtcTime="2026-12-18T06:52:11Z"><tt:Data><tt:SimpleItem Name="State" Value="true"/></tt:Data></tt:Message></wsnt:Message></wsnt:NotificationMessage>
    <wsnt:NotificationMessage><wsnt:Topic>tns1:RuleEngine/CellMotionDetector/Motion</wsnt:Topic>
      <wsnt:Message><tt:Message UtcTime="2026-12-18T06:52:30Z"><tt:Data><tt:SimpleItem Name="IsMotion" Value="false"/></tt:Data></tt:Message></wsnt:Message></wsnt:NotificationMessage>
  </tev:PullMessagesResponse>`;
  const evs = parseNotifications(xml);
  assert.equal(evs.length, 3);
  assert.equal(evs[0].at, Date.parse('2026-12-18T06:52:10Z'));
  assert.deepEqual(evs.map(classify), ['motion', 'person', null]);
  assert.equal(
    classify({
      topic: 'tns1:RuleEngine/FieldDetector/ObjectsInside',
      at: 0,
      items: { IsInside: 'true', ObjectType: 'Vehicle' },
    }),
    'vehicle',
  );
  assert.equal(
    classify({ topic: 'tns1:VideoSource/GlobalSceneChange/AnalyticsService', at: 0, items: { State: 'true' } }),
    null,
  );
  assert.equal(
    classify({ topic: 'tns1:RuleEngine/TamperDetector/Tamper', at: 0, items: { IsTamper: 'true' } }),
    'tamper',
  );
});

test('mat-nha: WS-Discovery → camera tìm thấy, đoán hãng', () => {
  const xml = `<SOAP-ENV:Envelope><SOAP-ENV:Body><d:ProbeMatches><d:ProbeMatch>
    <d:Scopes>onvif://www.onvif.org/type/video_encoder onvif://www.onvif.org/name/HIKVISION%20DS-2CD1043 onvif://www.onvif.org/hardware/DS-2CD1043G0-I</d:Scopes>
    <d:XAddrs>http://192.168.1.64/onvif/device_service http://[fe80::1]/onvif/device_service</d:XAddrs>
  </d:ProbeMatch></d:ProbeMatches></SOAP-ENV:Body></SOAP-ENV:Envelope>`;
  const f = parseProbeMatch('192.168.1.64', xml)!;
  assert.equal(f.xaddr, 'http://192.168.1.64/onvif/device_service');
  assert.equal(f.name, 'HIKVISION DS-2CD1043');
  assert.equal(f.brand, 'hikvision');
  assert.equal(parseProbeMatch('1.1.1.1', '<x/>'), null);
  assert.deepEqual(
    mergeFound([{ ...f, ip: '192.168.1.120' }, f, f]).map((x) => x.ip),
    ['192.168.1.64', '192.168.1.120'],
  );
  assert.equal(subnetHosts('192.168.1.7', 24).length, 253);
  assert.ok(!subnetHosts('192.168.1.7', 24).includes('192.168.1.7'));
  assert.deepEqual(subnetHosts(null, 24), []);
  for (const [s, b] of [
    ['DH-IPC-HFW1230S', 'dahua'],
    ['IPC-A22EP Imou', 'imou'],
    ['Tapo C200', 'tapo'],
    ['EZVIZ CS-C6N', 'ezviz'],
    ['RLC-510A', 'reolink'],
    ['abc', 'generic'],
  ] as const)
    assert.equal(guessBrand(s), b, s);
});

test('mat-nha: đường dẫn RTSP và xem lại theo hãng', () => {
  const hik = rtspDraft({ brand: 'hikvision', host: '192.168.1.64', channels: 2 });
  assert.equal(hik.length, 2);
  assert.equal(hik[0].streams.main, 'rtsp://192.168.1.64/Streaming/Channels/101');
  assert.equal(hik[1].streams.sub, 'rtsp://192.168.1.64/Streaming/Channels/202');
  assert.equal(
    rtspDraft({ brand: 'dahua', host: '10.0.0.2', port: 8554 })[0].streams.sub,
    'rtsp://10.0.0.2:8554/cam/realmonitor?channel=1&subtype=1',
  );
  assert.equal(rtspDraft({ brand: 'tapo', host: '10.0.0.3' })[0].streams.main, 'rtsp://10.0.0.3/stream1');
  assert.equal(rtspDraft({ brand: 'xiaomi', host: '10.0.0.3' }).length, 0, 'hãng khép kín không có đường dẫn');
  const d = new Date(2026, 11, 18, 6, 52, 0);
  assert.equal(hikTime(d), '20261218T065200Z');
  assert.equal(dahuaTime(d), '2026_12_18_06_52_00');
  assert.ok(brandOf('hikvision').playback!(1, d, d).startsWith('/Streaming/tracks/101?starttime=20261218T065200Z'));
  const u = urlDraft('rtsp://admin:x@1.2.3.4/live', 'Kho');
  assert.equal(u.streams.main, 'rtsp://1.2.3.4/live');
  assert.equal(u.host, '1.2.3.4');
  const ids = BRANDS.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(capsFor('hikvision', 'rtsp').playback, 'url');
  assert.equal(capsFor('ezviz', 'ezviz').playback, 'cloud');
  assert.equal(capsFor('generic', 'onvif', { ptz: true }).presets, true);
});

test('mat-nha: lưới chỉ phát trong giới hạn bộ giải mã, ưu tiên ô có sự kiện', () => {
  assert.equal(decoderBudget(null, false), 6);
  assert.equal(
    decoderBudget({ totalMemMb: 8000, lowRam: false, cores: 8, maxAvc: 32, maxHevc: 16, sdk: 34 }, false),
    16,
  );
  assert.equal(decoderBudget({ totalMemMb: 8000, lowRam: false, cores: 8, maxAvc: 6, maxHevc: 4, sdk: 34 }, false), 5);
  assert.equal(decoderBudget({ totalMemMb: 8000, lowRam: false, cores: 8, maxAvc: 32, maxHevc: 16, sdk: 34 }, true), 4);
  assert.equal(decoderBudget({ totalMemMb: 2000, lowRam: true, cores: 4, maxAvc: 0, maxHevc: 0, sdk: 29 }, false), 4);
  const live = liveTiles({ count: 20, grid: 9, page: 1, budget: 4, hot: [15, 2] });
  assert.deepEqual([...live], [15, 9, 10, 11], 'trang 2: ô 9–17, ưu tiên ô 15 đang có sự kiện, bỏ ô 2 ở trang khác');
  assert.equal(liveTiles({ count: 5, grid: 4, page: 9, budget: 9 }).size, 1, 'trang quá số trang → trang cuối');
  assert.equal(liveTiles({ count: 5, grid: 4, page: 0, budget: 9, paused: true }).size, 0);
  assert.equal(qualityFor(1, false, 'auto'), 'main');
  assert.equal(qualityFor(1, true, 'auto'), 'sub');
  assert.equal(qualityFor(4, false, 'off'), 'sub');
  assert.deepEqual([0, 1, 2, 5, 9].map(backoffMs), [1000, 2000, 4000, 30000, 30000]);
});

const cam = (id: string, name: string, extra: Partial<Camera> = {}): Camera => ({
  id,
  siteId: 'home',
  name,
  brand: 'hikvision',
  connector: 'rtsp',
  host: '192.168.1.64',
  channel: 1,
  streams: { main: 'rtsp://192.168.1.64/x' },
  caps: capsFor('hikvision', 'rtsp'),
  order: 0,
  createdAt: 0,
  ...extra,
});

test('mat-nha: hỏi camera bằng câu thường', () => {
  const now = new Date(2026, 11, 18, 9, 0, 0);
  const cams = [cam('a', 'Cổng trước'), cam('b', 'Bếp'), cam('c', 'Sân sau')];
  const f = parseAsk('Hôm nay ai đến nhà tôi?', cams, now);
  assert.deepEqual(f.kinds, ['person']);
  assert.equal(f.from, new Date(2026, 11, 18).getTime());
  assert.ok(!/tối/.test(f.summary), 'chữ "tôi" không bị hiểu là buổi tối');
  const g = parseAsk('xe vào sân đêm qua', cams, now);
  assert.deepEqual(g.kinds, ['vehicle']);
  assert.deepEqual(g.camIds, ['c']);
  assert.equal(g.from, new Date(2026, 11, 17, 22).getTime());
  const h = parseAsk('cổng trước lúc 7 giờ sáng nay', cams, now);
  assert.deepEqual(h.camIds, ['a']);
  assert.equal(h.from, new Date(2026, 11, 18, 6, 30).getTime());
  const ev = (camId: string, kind: CamEvent['kind'], at: Date): CamEvent => ({
    id: `${camId}${+at}`,
    camId,
    kind,
    at: +at,
    source: 'camera',
  });
  const events = [
    ev('a', 'person', new Date(2026, 11, 18, 7, 0)),
    ev('a', 'motion', new Date(2026, 11, 18, 7, 1)),
    ev('b', 'person', new Date(2026, 11, 17, 7)),
  ];
  assert.equal(applyAsk(events, f).length, 1);
  assert.equal(applyAsk(events, h).length, 2);
});

test('mat-nha: gộp sự kiện trùng, giữ 30 ngày', () => {
  const now = Date.UTC(2026, 11, 18);
  const a: CamEvent = { id: '1', camId: 'x', kind: 'person', at: now - 5000, source: 'camera' };
  let r = mergeEvent([], a, now);
  assert.equal(r.added, true);
  r = mergeEvent(r.list, { ...a, id: '2', at: now - 1000, thumb: 'file://t.jpg' }, now);
  assert.equal(r.added, false);
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0].thumb, 'file://t.jpg');
  r = mergeEvent(r.list, { ...a, id: '3', at: now + MERGE_MS + 1 }, now);
  assert.equal(r.list.length, 2);
  assert.equal(r.list[0].id, '3', 'mới nhất trước');
  r = mergeEvent(r.list, { ...a, id: 'old', kind: 'vehicle', at: now - 31 * 86_400_000 }, now);
  assert.ok(!r.list.some((e) => e.id === 'old'));
});

test('mat-nha: tóm tắt đêm qua viết trên máy', () => {
  const now = new Date(2026, 11, 18, 8, 0);
  const r = lastNight(now);
  assert.equal(r.from, new Date(2026, 11, 17, 22).getTime());
  assert.equal(r.to, new Date(2026, 11, 18, 7).getTime());
  const cams = [cam('a', 'Cổng trước'), cam('g', 'Gara')];
  const evs: CamEvent[] = [
    { id: '1', camId: 'a', kind: 'person', at: +new Date(2026, 11, 18, 6, 52), source: 'camera' },
    { id: '2', camId: 'g', kind: 'package', at: +new Date(2026, 11, 18, 6, 58), source: 'camera' },
    { id: '3', camId: 'g', kind: 'person', at: +new Date(2026, 11, 18, 9, 0), source: 'camera' },
  ];
  const d = buildDigest(evs, cams, r);
  assert.equal(d.counts.person, 1);
  assert.equal(d.counts.package, 1);
  assert.match(d.text, /Cổng trước lúc 06:52/);
  assert.match(d.text, /giao hàng/);
  assert.equal(buildDigest([], cams, r).text, 'Nhà yên tĩnh, không có sự kiện nào.');
});

test('mat-nha: điểm an ninh', () => {
  assert.equal(weakPassword({ user: 'admin', pass: '12345' }), true);
  assert.equal(weakPassword({ user: 'admin', pass: 'admin' }), true);
  assert.equal(weakPassword({ user: 'admin', pass: 'Tr0ng-Nh4!' }), false);
  const cams = [cam('a', 'Cổng'), cam('b', 'Kho', { host: '113.161.1.2' })];
  const r = securityReport({
    cams,
    creds: { a: { user: 'admin', pass: '123456' }, b: { user: 'admin', pass: 'Tr0ng-Nh4!' } },
    events: [],
    appLock: false,
  });
  assert.deepEqual(
    r.issues.map((i) => i.id),
    ['public-b', 'weak-a', 'applock'],
  );
  assert.equal(r.score, 100 - 15 - 12 - 6);
  assert.equal(securityReport({ cams: [], creds: {}, events: [], appLock: false }).score, 0);
});

test('mat-nha: chia sẻ gia đình mã hoá đầu-cuối', () => {
  const code = 'ABCD-EFGH-JK';
  assert.equal(normalizeCode(code), 'ABCDEFGHJK');
  assert.equal(shareIdOf(code), shareIdOf('abcdefghjk'));
  assert.notEqual(shareIdOf(code), shareIdOf('ABCDEFGHJL'));
  const plain = JSON.stringify({ cams: [{ name: 'Cổng', pass: 'mật khẩu 🔑' }] });
  const box = seal(code, plain);
  assert.ok(!box.includes('Cổng'));
  assert.equal(open('abcdefghjk', box), plain);
  assert.throws(() => open('ABCDEFGHJL', box), /Mã chia sẻ không đúng/);
  assert.notEqual(seal(code, plain), box, 'nonce ngẫu nhiên');
});

test('mat-nha: chữ ký API Imou và Tuya', () => {
  // Ví dụ chuẩn của tài liệu Imou (chữ ký MD5 cũ).
  assert.equal(
    imouSign(1706511734, 'f5a1ae2d-c09c-4d39-a744-83a5c2c653c2', 'test123456789test123456789', 'md5'),
    'fd37b62889e4757c58b8f3bf05fb9976',
  );
  const secret = 'test123456789test123456789';
  const raw = 'time:1706511734,nonce:n,appSecret:' + secret;
  const want = createHmac('sha256', node('sha256', secret)).update(raw).digest('base64');
  assert.equal(imouSign(1706511734, 'n', secret, 'hmac'), want);
  assert.equal(md5Hex('abc'), node('md5', 'abc'));

  const sts = tuyaStringToSign('get', '/v1.0/token?grant_type=1&b=2', '');
  assert.equal(sts, `GET\n${node('sha256', '')}\n\n/v1.0/token?b=2&grant_type=1`);
  const sign = tuyaSign('cid', 'sec', '1700000000000', '', sts, 'tok');
  assert.equal(sign, createHmac('sha256', 'sec').update(`cidtok1700000000000${sts}`).digest('hex').toUpperCase());
});

test('mat-nha: AI lọc báo động giả và gắn nhãn', async () => {
  const { applyAiLabel, parseAiLabel } = await import('../apps/mat-nha/src/lib/label');
  const ev: CamEvent = { id: '1', camId: 'a', kind: 'motion', at: 0, source: 'camera' };
  assert.equal(parseAiLabel({ kind: 'robot', label: 'x' }), null);
  assert.equal(parseAiLabel(null), null);
  const pkg = applyAiLabel(ev, parseAiLabel({ kind: 'package', label: '  Shipper   giao hàng ' }));
  assert.deepEqual([pkg.event.kind, pkg.event.label, pkg.falseAlarm], ['package', 'Shipper giao hàng', false]);
  const none = applyAiLabel(ev, { kind: 'none', label: '' });
  assert.equal(none.falseAlarm, true);
  assert.equal(none.event.kind, 'motion');
  const person = applyAiLabel({ ...ev, kind: 'person' }, { kind: 'none', label: '' });
  assert.equal(person.falseAlarm, false, 'camera đã báo người thì không bỏ báo');
  assert.equal(applyAiLabel(ev, null).event, ev);
});

test('mat-nha: xem từ xa qua Hub — phòng relay, đổi địa chỉ, cùng mạng', () => {
  const sha = (x: string) => createHash('sha256').update(x).digest('hex');
  assert.equal(relayRoom('ab-cd 12'), sha('ABCD12:relay'));
  assert.notEqual(relayRoom('ABCD12'), shareIdOf('ABCD12'));
  assert.deepEqual(rtspHostPort('rtsp://admin:p%40ss@192.168.1.64/Streaming/Channels/101'), {
    host: '192.168.1.64',
    port: 554,
  });
  assert.deepEqual(rtspHostPort('rtsp://10.0.0.5:8554/live'), { host: '10.0.0.5', port: 8554 });
  assert.equal(rtspHostPort('https://x/y'), null);
  assert.equal(
    toLocalTunnel('rtsp://admin:pw@192.168.1.64:554/ch1?x=1', 40123),
    'rtsp://admin:pw@127.0.0.1:40123/ch1?x=1',
  );
  assert.equal(toLocalTunnel('rtsp://192.168.1.64/a', 5000), 'rtsp://127.0.0.1:5000/a');
  assert.equal(sameSubnet('192.168.1.20', '192.168.1.64', 24), true);
  assert.equal(sameSubnet('192.168.0.20', '192.168.1.64', 24), false);
  assert.equal(sameSubnet('10.1.2.3', '10.1.200.4', 16), true);
  assert.equal(sameSubnet(null, '192.168.1.64', 24), false);
  assert.deepEqual(
    allowedTargets(['rtsp://a@192.168.1.64/x', 'rtsp://192.168.1.64:554/y', null, 'rtsp://192.168.1.65:8554/z']),
    ['192.168.1.64:554', '192.168.1.65:8554'],
  );
});

test('mat-nha: quét sâu — SADP, Dahua, XMeye, SSDP, mDNS, cổng, gộp', async () => {
  const s = await import('../apps/mat-nha/src/lib/scan');
  const sadp =
    '<?xml version="1.0" encoding="UTF-8"?><ProbeMatch><Uuid>X</Uuid><Types>inquiry</Types>' +
    '<DeviceType>139</DeviceType><DeviceDescription>DS-2CD1023G0E-I</DeviceDescription><DeviceSN>DS-2CD1023G0E-I20200101AAWRE12345678</DeviceSN>' +
    '<CommandPort>8000</CommandPort><HttpPort>80</HttpPort><MAC>44-19-B6-AA-BB-CC</MAC><IPv4Address>192.168.1.64</IPv4Address>' +
    '<Activated>false</Activated></ProbeMatch>';
  const h = s.parseSadp(sadp)!;
  assert.equal(h.ip, '192.168.1.64');
  assert.equal(h.brand, 'hikvision');
  assert.equal(h.activated, false);
  assert.deepEqual(h.ports, [80, 8000]);
  assert.ok(s.sadpProbe('ab-cd').includes('<Uuid>AB-CD</Uuid>'));

  const probe = s.dahuaProbe();
  assert.deepEqual([...probe.subarray(0, 8)], [0x20, 0, 0, 0, 0x44, 0x48, 0x49, 0x50]);
  const bodyLen = probe.length - 32;
  assert.equal(probe[16] | (probe[17] << 8), bodyLen);
  const reply = new Uint8Array([
    ...probe.subarray(0, 32),
    ...new TextEncoder().encode(
      JSON.stringify({
        method: 'client.notifyDevInfo',
        params: {
          deviceInfo: {
            DeviceType: 'IPC-HFW1230S',
            IPv4Address: { IPAddress: '192.168.1.108' },
            SerialNo: '6G0',
            Mac: 'AA:BB',
            Port: 37777,
            HttpPort: 80,
            Vendor: 'Dahua',
          },
        },
      }) + '\n\0\0',
    ),
  ]);
  const d = s.parseDahua(reply)!;
  assert.equal(d.ip, '192.168.1.108');
  assert.equal(d.brand, 'dahua');
  assert.deepEqual(d.ports, [37777, 80]);
  assert.equal(s.parseDahua(probe), null);

  assert.equal(s.xmIp('0x6401A8C0'), '192.168.1.100');
  const xm = new Uint8Array([
    ...s.xmProbe(),
    ...new TextEncoder().encode(
      JSON.stringify({
        'NetWork.NetCommon': { HostIP: '0x6401A8C0', TCPPort: 34567, HttpPort: 80, SN: 'abc', MAC: '00:12' },
        Ret: 100,
      }),
    ),
  ]);
  const x = s.parseXm(xm)!;
  assert.equal(x.ip, '192.168.1.100');
  assert.deepEqual(x.ports, [34567, 80]);
  assert.equal(s.parseXm(s.xmProbe()), null);

  const ssdp = s.parseSsdp(
    'HTTP/1.1 200 OK\r\nLOCATION: http://192.168.1.70:49152/desc.xml\r\nSERVER: Linux UPnP/1.0\r\nST: upnp:rootdevice\r\n\r\n',
  )!;
  assert.equal(ssdp.location, 'http://192.168.1.70:49152/desc.xml');
  assert.equal(s.parseSsdp('M-SEARCH * HTTP/1.1\r\n'), null);
  const cam = s.parseUpnpDescription(
    '<root><device><manufacturer>Hikvision</manufacturer><modelName>DS-7608NI</modelName><friendlyName>NVR</friendlyName></device></root>',
    '192.168.1.70',
  );
  assert.equal(cam?.brand, 'hikvision');
  assert.equal(
    s.parseUpnpDescription(
      '<root><device><manufacturer>Samsung</manufacturer><modelName>Smart TV</modelName></device></root>',
      '192.168.1.9',
    ),
    null,
  );

  assert.equal(s.parseMdns({ name: 'Living', type: '_rtsp._tcp.', host: '192.168.1.5', port: 554 })?.rtspPort, 554);
  assert.equal(s.parseMdns({ name: 'Printer', type: '_hap._tcp.', host: '192.168.1.6', port: 80 }), null);

  assert.equal(s.looksLikeCamera([80]), false);
  assert.equal(s.looksLikeCamera([80, 554]), true);
  assert.equal(s.brandFromWeb('App-webs/', '').brand, 'hikvision');
  assert.equal(s.brandFromWeb('nginx', '<title>Router</title>').camera, false);

  const merged = s.mergeScan([
    { ip: '192.168.1.64', brand: 'generic', ports: [554, 80], sources: ['port'] },
    h,
    {
      ip: '192.168.1.64',
      brand: 'hikvision',
      name: 'Cổng',
      xaddr: 'http://192.168.1.64/onvif/device_service',
      ports: [],
      sources: ['onvif'],
    },
    { ip: '192.168.1.9', brand: 'generic', ports: [554, 37777], sources: ['port'] },
  ]);
  assert.equal(merged.length, 2);
  assert.deepEqual(
    merged.map((m) => m.ip),
    ['192.168.1.9', '192.168.1.64'],
  );
  const [dh, hik] = merged;
  assert.equal(hik.name, 'Cổng');
  assert.equal(hik.activated, false);
  assert.deepEqual(hik.ports, [80, 554, 8000]);
  assert.equal(hik.rtspPort, 554);
  assert.deepEqual(hik.sources.sort(), ['onvif', 'port', 'sadp']);
  assert.equal(dh.brand, 'dahua');
});

test('mat-nha: camera chưa vào Wi‑Fi — tên Wi‑Fi, Bluetooth, app hãng', async () => {
  const n = await import('../apps/mat-nha/src/lib/nearby');
  assert.deepEqual(n.matchSsid('EZVIZ_C12345678'), { brand: 'ezviz', sure: true });
  assert.deepEqual(n.matchSsid('Tapo_Cam_7A2B'), { brand: 'tapo', sure: true });
  assert.deepEqual(n.matchSsid('GW_AP_123456'), { brand: 'yoosee', sure: true });
  assert.equal(n.matchSsid('Nha Hop 5G'), null);
  assert.equal(n.matchSsid('IPC_8A3F21')?.sure, false);
  assert.deepEqual(n.matchBle({ address: 'a', name: 'Tapo_C200', uuids: [] }), { brand: 'tapo', sure: true });
  assert.equal(n.matchBle({ address: 'b', name: 'Mi Band 8', uuids: ['0000fe95-0000-1000-8000-00805f9b34fb'] }), null);
  assert.deepEqual(n.matchBle({ address: 'c', name: '', uuids: ['0000fd50-0000-1000-8000-00805f9b34fb'] }), {
    brand: 'tuya',
    sure: false,
  });
  const list = n.nearbyCams(
    [
      { ssid: 'IPC_8A3F21', bssid: '1', level: -40 },
      { ssid: 'EZVIZ_C1', bssid: '2', level: -70 },
      { ssid: 'EZVIZ_C1', bssid: '3', level: -60 },
      { ssid: 'Home', bssid: '4', level: -30 },
    ],
    [{ address: 'x', name: 'Tapo_C210', rssi: -50 }],
  );
  assert.deepEqual(
    list.map((c) => c.label),
    ['Tapo_C210', 'EZVIZ_C1', 'IPC_8A3F21'],
  );
  assert.equal(list[1].app?.android, 'com.ezviz');
  assert.ok(n.playStoreUrl('com.ezviz').endsWith('id=com.ezviz'));
});

test('mat-nha: thẻ tình trạng nhà — mất kết nối, sự kiện hôm nay', async () => {
  const s = await import('../apps/mat-nha/src/lib/status');
  const now = new Date(2026, 11, 27, 21, 0);
  const at = (h: number) => new Date(2026, 11, 27, h).getTime();
  const ev = (camId: string, kind: CamEvent['kind'], t: number) => ({
    id: `${camId}${kind}${t}`,
    camId,
    kind,
    at: t,
    source: 'camera' as const,
  });
  const events = [
    ev('a', 'online', at(20)),
    ev('b', 'offline', at(19)),
    ev('a', 'offline', at(18)),
    ev('c', 'person', at(10)),
    ev('c', 'motion', new Date(2026, 11, 26, 23).getTime()),
  ];
  assert.deepEqual([...s.offlineIds(events)], ['b']);
  assert.equal(s.eventsToday(events, now), 1);
  assert.deepEqual(s.homeStatus(9, 1, 3, 'away'), {
    title: '1 camera mất kết nối',
    sub: '8/9 camera trực tuyến · 3 sự kiện hôm nay',
    ok: false,
    modeText: 'Vắng nhà',
  });
  assert.equal(s.homeStatus(4, 0, 0, 'home').title, 'Nhà đang an toàn');
});
