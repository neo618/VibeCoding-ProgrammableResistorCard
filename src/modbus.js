const { crc16LE } = require('./crc16');

const DEVICE_ADDR = 0x01;
const FUNC_CODE = 0x10;
const REG_START = 0x0006;
const REG_COUNT = 0x0002;
const DATA_BYTES = 0x04;

/**
 * 根据电阻值组装 Modbus RTU 发送帧 (13字节)
 * @param {number} resistanceOhm - 电阻值 (Ω), 0 ~ 0xFFFFFFFF
 * @returns {Buffer} 13字节发送帧
 */
function buildFrame(resistanceOhm) {
  const value = resistanceOhm >>> 0;

  const lowWord = value & 0xFFFF;
  const highWord = (value >> 16) & 0xFFFF;

  // CDAB 小端序：低16位寄存器在前，但每个寄存器内是大端序（高字节在前）
  const dataBytes = [
    (lowWord >> 8) & 0xFF,   // 低16位的高字节
    lowWord & 0xFF,           // 低16位的低字节
    (highWord >> 8) & 0xFF,   // 高16位的高字节
    highWord & 0xFF           // 高16位的低字节
  ];

  const header = [
    DEVICE_ADDR,
    FUNC_CODE,
    (REG_START >> 8) & 0xFF,
    REG_START & 0xFF,
    (REG_COUNT >> 8) & 0xFF,
    REG_COUNT & 0xFF,
    DATA_BYTES
  ];

  const preCRC = [...header, ...dataBytes];
  const crc = crc16LE(preCRC);

  return Buffer.from([...preCRC, ...crc]);
}

/**
 * 解析响应帧
 * @param {Buffer|number[]} buffer - 接收到的数据
 * @returns {{ valid: boolean, addr: number, func: number, regStart: number, regCount: number, crcValid: boolean, raw: number[], error?: string }}
 */
function parseResponse(buffer) {
  const arr = Buffer.isBuffer(buffer) ? Array.from(buffer) : buffer;

  if (arr.length < 8) {
    return { valid: false, error: `响应长度不足: ${arr.length} 字节 (需至少8字节)`, addr: 0, func: 0, regStart: 0, regCount: 0, crcValid: false, raw: arr };
  }

  const addr = arr[0];
  const func = arr[1];
  const regStart = (arr[2] << 8) | arr[3];
  const regCount = (arr[4] << 8) | arr[5];

  const dataForCRC = arr.slice(0, 6);
  const expectedCRC = crc16LE(dataForCRC);

  const crcValid = expectedCRC[0] === arr[6] && expectedCRC[1] === arr[7];
  const valid = crcValid && addr === DEVICE_ADDR && func === FUNC_CODE;

  return { valid, addr, func, regStart, regCount, crcValid, raw: arr };
}

/**
 * 格式化 Buffer/数组为十六进制字符串 (空格分隔, 大写)
 * @param {Buffer|number[]} buffer
 * @returns {string}
 */
function formatHex(buffer) {
  const arr = Buffer.isBuffer(buffer) ? Array.from(buffer) : buffer;
  return arr.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

/**
 * 从十六进制字符串解析为 Buffer
 * @param {string} hexStr
 * @returns {Buffer}
 */
function parseHex(hexStr) {
  const bytes = hexStr.trim().split(/\s+/).map(s => parseInt(s, 16));
  return Buffer.from(bytes);
}

/**
 * 自测
 * @returns {boolean}
 */
function selfTest() {
  const tests = [
    {
      name: '帧组装: 2345Ω',
      input: 2345,
      expectedHex: '01 10 00 06 00 02 04 09 29 00 00 A1 D1'
    },
    {
      name: '帧组装: 15000Ω',
      input: 15000,
      expectedHex: '01 10 00 06 00 02 04 3A 98 00 00 FE B2'
    },
    {
      name: '帧组装: 0Ω',
      input: 0,
      expectedHex: null
    },
    {
      name: '帧组装: 1000Ω (1kΩ)',
      input: 1000,
      expectedHex: null
    },
    {
      name: '帧组装: 100000Ω (100kΩ)',
      input: 100000,
      expectedHex: null
    }
  ];

  let allPassed = true;
  for (const test of tests) {
    const frame = buildFrame(test.input);
    const hex = formatHex(frame);

    if (test.expectedHex) {
      const passed = hex === test.expectedHex.toUpperCase();
      if (!passed) allPassed = false;
      console.log(`${passed ? '✅' : '❌'} ${test.name} | 期望: ${test.expectedHex} | 实际: ${hex}`);
    } else {
      const valid = frame.length === 13;
      if (!valid) allPassed = false;
      console.log(`${valid ? '✅' : '❌'} ${test.name} | 帧长度=${frame.length} | ${hex}`);
    }
  }

  // 响应解析测试
  console.log('');
  const respBuffer = Buffer.from([0x01, 0x10, 0x00, 0x06, 0x00, 0x02, 0xA1, 0xC9]);
  const result = parseResponse(respBuffer);
  const respOk = result.valid && result.crcValid;
  console.log(`${respOk ? '✅' : '❌'} 响应解析: 01 10 00 06 00 02 A1 C9 | valid=${result.valid} crcValid=${result.crcValid}`);
  if (!respOk) allPassed = false;

  // 错误 CRC 检测
  const badBuf = Buffer.from([0x01, 0x10, 0x00, 0x06, 0x00, 0x02, 0x00, 0x00]);
  const badResult = parseResponse(badBuf);
  const badOk = !badResult.crcValid && !badResult.valid;
  console.log(`${badOk ? '✅' : '❌'} 错误CRC检测: 应检测出无效CRC | detected=${!badResult.crcValid}`);
  if (!badOk) allPassed = false;

  // 边界：最大32位值
  const maxFrame = buildFrame(0xFFFFFFFF);
  const maxData = formatHex(maxFrame.slice(7, 11));
  const maxOk = maxData === 'FF FF FF FF';
  console.log(`${maxOk ? '✅' : '❌'} 边界: 0xFFFFFFFF | 数据部分: ${maxData}`);
  if (!maxOk) allPassed = false;

  return allPassed;
}

module.exports = { buildFrame, parseResponse, formatHex, parseHex, selfTest };
