// 纯 Node.js 集成测试（无需 Electron 窗口）
const { buildFrame, formatHex, parseResponse } = require('../src/modbus');
const { crc16LE } = require('../src/crc16');

console.log('=== 程控电阻卡调试助手 集成测试 ===\n');

let passed = 0, failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
    passed++;
  } catch (e) {
    console.log(`❌ ${name}: ${e.message}`);
    failed++;
  }
}

// 1. CRC 验证
test('CRC: 2345Ω帧 → A1 D1', () => {
  const data = [0x01,0x10,0x00,0x06,0x00,0x02,0x04,0x09,0x29,0x00,0x00];
  const [lo, hi] = crc16LE(data);
  if (lo !== 0xA1 || hi !== 0xD1) throw new Error(`期望 [A1, D1], 实际 [${lo.toString(16)}, ${hi.toString(16)}]`);
});

test('CRC: 15000Ω帧 → FE B2', () => {
  const data = [0x01,0x10,0x00,0x06,0x00,0x02,0x04,0x3A,0x98,0x00,0x00];
  const [lo, hi] = crc16LE(data);
  if (lo !== 0xFE || hi !== 0xB2) throw new Error(`期望 [FE, B2], 实际 [${lo.toString(16)}, ${hi.toString(16)}]`);
});

test('CRC: 响应帧 → A1 C9', () => {
  const data = [0x01,0x10,0x00,0x06,0x00,0x02];
  const [lo, hi] = crc16LE(data);
  if (lo !== 0xA1 || hi !== 0xC9) throw new Error(`期望 [A1, C9], 实际 [${lo.toString(16)}, ${hi.toString(16)}]`);
});

// 2. 帧组装
test('帧组装: 2345Ω = 文档示例', () => {
  const frame = buildFrame(2345);
  const hex = formatHex(frame);
  if (hex !== '01 10 00 06 00 02 04 09 29 00 00 A1 D1') throw new Error(hex);
});

test('帧组装: 15000Ω = 文档示例', () => {
  const frame = buildFrame(15000);
  const hex = formatHex(frame);
  if (hex !== '01 10 00 06 00 02 04 3A 98 00 00 FE B2') throw new Error(hex);
});

// 3. 响应解析
test('响应解析: 正常响应', () => {
  const buf = [0x01,0x10,0x00,0x06,0x00,0x02,0xA1,0xC9];
  const result = parseResponse(buf);
  if (!result.valid) throw new Error('valid 应为 true');
  if (!result.crcValid) throw new Error('CRC 应通过');
});

test('响应解析: 错误CRC检测', () => {
  const buf = [0x01,0x10,0x00,0x06,0x00,0x02,0x00,0x00];
  const result = parseResponse(buf);
  if (result.crcValid) throw new Error('CRC 应失败');
});

// 4. 边界
test('边界: 0Ω', () => {
  if (buildFrame(0).length !== 13) throw new Error('帧长度应为13');
});

test('边界: 0xFFFFFFFF', () => {
  const frame = buildFrame(0xFFFFFFFF);
  if (frame[7] !== 0xFF || frame[8] !== 0xFF || frame[9] !== 0xFF || frame[10] !== 0xFF)
    throw new Error('数据部分应为全FF');
});

// 5. 预设值常用电阻组装正确
test('预设: 1kΩ 帧正确', () => {
  const frame = buildFrame(1000);
  if (frame.length !== 13) throw new Error('帧长度应为13');
  // 1000 = 0x03E8, 低16位=0x03E8, 高16位=0x0000
  const lowWord = (frame[7] << 8) | frame[8];
  if (lowWord !== 0x03E8) throw new Error(`低16位期望0x03E8, 实际0x${lowWord.toString(16)}`);
});

test('预设: 100kΩ 帧正确', () => {
  const frame = buildFrame(100000);
  if (frame.length !== 13) throw new Error('帧长度应为13');
  // 100000 = 0x000186A0, 低16位=0x86A0, 高16位=0x0001
  const lowWord = (frame[7] << 8) | frame[8];
  const highWord = (frame[9] << 8) | frame[10];
  if (lowWord !== 0x86A0) throw new Error(`低16位期望0x86A0, 实际0x${lowWord.toString(16)}`);
  if (highWord !== 0x0001) throw new Error(`高16位期望0x0001, 实际0x${highWord.toString(16)}`);
});

console.log(`\n=== 结果: ${passed} 通过, ${failed} 失败 ===`);
process.exit(failed > 0 ? 1 : 0);
