import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchBySerial, parseLabelQr, pickForLabel } from '../apps/mat-nha/src/lib/qr';
import { brandFromPorts, mergeScan, SCAN_PORTS, type ScanDevice } from '../apps/mat-nha/src/lib/scan';
import { brandOf } from '../apps/mat-nha/src/brands';
import { setPrefill, takePrefill } from '../apps/mat-nha/src/prefill';

const dev = (p: Partial<ScanDevice>): ScanDevice => ({
  ip: '192.168.1.2',
  brand: 'generic',
  ports: [],
  sources: [],
  ...p,
});

test('QR nhãn Ezviz: các dòng domain / serial / mã xác minh / model', () => {
  const r = parseLabelQr('smart.ys7.com\r\nE12345678\r\nABCDEF\r\nCS-C6N-A0-1C2WFR');
  assert.deepEqual(r, { brand: 'ezviz', serial: 'E12345678', code: 'ABCDEF', model: 'CS-C6N-A0-1C2WFR' });
});

test('QR nhãn Hikvision (Hik-Connect): model DS- cho hãng Hikvision', () => {
  const r = parseLabelQr('www.hik-connect.com\nD12345678\nQWERTY\nDS-2CD1023G0-IU');
  assert.equal(r?.brand, 'hikvision');
  assert.equal(r?.serial, 'D12345678');
  assert.equal(r?.code, 'QWERTY');
});

test('QR không có domain: serial 9 ký tự + mã 6 chữ hoa là Ezviz', () => {
  assert.equal(parseLabelQr('C98765432\nXYZABC')?.brand, 'ezviz');
});

test('QR nhãn Imou: SN, DT, SC (mã an toàn) theo cặp khoá:giá trị', () => {
  const r = parseLabelQr('{SN:7F0ABCDPAZ12345,DT:IPC-A22EP,SC:L2a3b4c5,NC:01}');
  assert.equal(r?.brand, 'imou');
  assert.equal(r?.serial, '7F0ABCDPAZ12345');
  assert.equal(r?.code, 'L2a3b4c5');
  assert.equal(r?.model, 'IPC-A22EP');
});

test('QR Dahua có model DH- cho hãng Dahua dù có SC', () => {
  assert.equal(parseLabelQr('SN:6J0ABC1234567,DT:DH-IPC-HFW1230S,SC:abc123')?.brand, 'dahua');
});

test('QR dạng JSON và nhãn "S/N:"', () => {
  const j = parseLabelQr('{"sn":"ab1234567","verifyCode":"QWEASD","model":"CS-H8C"}');
  assert.equal(j?.serial, 'AB1234567');
  assert.equal(j?.code, 'QWEASD');
  assert.equal(j?.brand, 'ezviz');
  assert.equal(parseLabelQr('S/N: 4K01234PAJ00001\nPassword: abc12345')?.serial, '4K01234PAJ00001');
});

test('QR chứa đường dẫn RTSP hoặc ONVIF thì trả url, không đoán serial', () => {
  assert.deepEqual(parseLabelQr('rtsp://192.168.1.10:554/stream1'), {
    brand: 'generic',
    url: 'rtsp://192.168.1.10:554/stream1',
  });
  assert.equal(parseLabelQr('http://192.168.1.9:2020/onvif/device_service')?.url?.endsWith('device_service'), true);
});

test('QR Reolink UID và serial trần', () => {
  assert.deepEqual(parseLabelQr('95270001ABCDEFGH'), { brand: 'reolink', serial: '95270001ABCDEFGH' });
  assert.equal(parseLabelQr('2L01234PAZ5678')?.serial, '2L01234PAZ5678');
});

test('QR không phải của camera thì null', () => {
  assert.equal(parseLabelQr(''), null);
  assert.equal(parseLabelQr('https://www.example.com/promo'), null);
  assert.equal(parseLabelQr('Xin chào'), null);
});

test('khớp serial: SADP trả DeviceSN dài, so phần đuôi; Dahua trả đúng serial', () => {
  const list = [
    dev({ ip: '192.168.1.20', brand: 'hikvision', serial: 'DS-2CD1023G0-IU20200101AAWRE12345678' }),
    dev({ ip: '192.168.1.30', brand: 'dahua', serial: '6J0ABC1234567' }),
  ];
  assert.equal(matchBySerial(list, 'E12345678')?.ip, '192.168.1.20');
  assert.equal(matchBySerial(list, '6j0abc1234567')?.ip, '192.168.1.30');
  assert.equal(matchBySerial(list, 'X99999999'), undefined);
  assert.equal(matchBySerial(list, '123'), undefined);
});

test('chọn camera theo nhãn: serial trước, rồi một camera cùng hãng duy nhất (chưa chắc)', () => {
  const none = () => false;
  const a = dev({ ip: '192.168.1.5', brand: 'ezviz', serial: 'CS-C6N0120200101E12345678' });
  const b = dev({ ip: '192.168.1.6', brand: 'ezviz' });
  assert.deepEqual(pickForLabel([a, b], { brand: 'ezviz', serial: 'E12345678' }, none), { device: a, sure: true });
  // Serial khác, chỉ một máy cùng hãng không báo serial: đề nghị nhưng ghi là chưa chắc.
  assert.deepEqual(pickForLabel([a, b], { brand: 'ezviz', serial: 'E00000000' }, none), { device: b, sure: false });
  // Không serial, hai máy cùng hãng: không đoán.
  assert.deepEqual(pickForLabel([a, b], { brand: 'ezviz', code: 'ABCDEF' }, none), { sure: false });
  // Máy đã thêm không tính.
  assert.deepEqual(
    pickForLabel([a, b], { brand: 'ezviz', code: 'ABCDEF' }, (ip) => ip === a.ip),
    {
      device: b,
      sure: false,
    },
  );
  // Hãng chung chung: không đoán.
  assert.deepEqual(pickForLabel([b], { brand: 'generic' }, none), { sure: false });
});

test('Tapo: quét cổng 2020 (ONVIF), nhận hãng và cổng ONVIF', () => {
  assert.ok(SCAN_PORTS.includes(2020));
  assert.equal(brandFromPorts([554, 2020]), 'tapo');
  const [d] = mergeScan([{ ip: '192.168.1.40', ports: [554, 2020], sources: ['port'] }]);
  assert.equal(d.brand, 'tapo');
  assert.equal(d.httpPort, 2020);
  assert.equal(brandOf('tapo').onvifPort, 2020);
  assert.equal(brandOf('hikvision').onvifPort, undefined);
});

test('mật khẩu từ nhãn: lấy một lần, đúng khoá', () => {
  setPrefill('192.168.1.5', { user: 'admin', pass: 'ABCDEF' });
  assert.equal(takePrefill('192.168.1.6'), null);
  assert.deepEqual(takePrefill('192.168.1.5'), { user: 'admin', pass: 'ABCDEF' });
  assert.equal(takePrefill('192.168.1.5'), null);
});
