/**
 * Modbus CRC16 计算模块
 * 多项式: 0xA001 (反转的 0x8005)
 * 初始值: 0xFFFF
 * 结果: 小端序 (低字节在前发送)
 */

/**
 * 计算 Modbus CRC16
 * @param {Buffer|Uint8Array|number[]} data - 输入数据
 * @returns {number} 16位 CRC 值
 */
function crc16(data) {
  let crc = 0xFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      if (crc & 0x0001) {
        crc = (crc >> 1) ^ 0xA001;
      } else {
        crc = crc >> 1;
      }
    }
  }
  return crc & 0xFFFF;
}

/**
 * 计算 CRC16 并返回小端序的两个字节 [低字节, 高字节]
 * @param {Buffer|Uint8Array|number[]} data
 * @returns {number[]} [crcLow, crcHigh]
 */
function crc16LE(data) {
  const crc = crc16(data);
  return [crc & 0xFF, (crc >> 8) & 0xFF];
}

/**
 * 运行自测
 * @returns {boolean} 是否全部通过
 */
function selfTest() {
  const tests = [
    {
      name: 'CRC16: 2345Ω 发送帧 (前11字节)',
      input: [0x01, 0x10, 0x00, 0x06, 0x00, 0x02, 0x04, 0x09, 0x29, 0x00, 0x00],
      expectedCRC: [0xA1, 0xD1]
    },
    {
      name: 'CRC16: 15000Ω 发送帧 (前11字节)',
      input: [0x01, 0x10, 0x00, 0x06, 0x00, 0x02, 0x04, 0x3A, 0x98, 0x00, 0x00],
      expectedCRC: [0xFE, 0xB2]
    },
    {
      name: 'CRC16: 响应帧 (前6字节)',
      input: [0x01, 0x10, 0x00, 0x06, 0x00, 0x02],
      expectedCRC: [0xA1, 0xC9]
    }
  ];

  let allPassed = true;
  for (const test of tests) {
    const result = crc16LE(test.input);
    const passed = result[0] === test.expectedCRC[0] && result[1] === test.expectedCRC[1];
    const fmtHex = (arr) => arr.map(b => '0x' + b.toString(16).toUpperCase().padStart(2, '0')).join(', ');
    console.log(`${passed ? '✅' : '❌'} ${test.name} | 期望: [${fmtHex(test.expectedCRC)}] | 实际: [${fmtHex(result)}]`);
    if (!passed) allPassed = false;
  }
  return allPassed;
}

module.exports = { crc16, crc16LE, selfTest };
