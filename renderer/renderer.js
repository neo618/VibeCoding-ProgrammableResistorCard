// === 程控电阻卡调试助手 — 渲染进程 ===
// 注意：contextIsolation 开启，不能 require Node 模块
// CRC16 和 Modbus 帧组装逻辑在此内联

// ====== CRC16 内联 ======
function crc16(data) {
  let crc = 0xFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      if (crc & 0x0001) crc = (crc >> 1) ^ 0xA001;
      else crc = crc >> 1;
    }
  }
  return crc & 0xFFFF;
}

function crc16LE(data) {
  const c = crc16(data);
  return [c & 0xFF, (c >> 8) & 0xFF];
}

// ====== Modbus 帧组装内联 ======
const DEVICE_ADDR = 0x01;
const FUNC_CODE = 0x10;
const REG_START = 0x0006;
const REG_COUNT = 0x0002;
const DATA_BYTES = 0x04;

function buildFrame(resistanceOhm) {
  const value = resistanceOhm >>> 0;
  const lowWord = value & 0xFFFF;
  const highWord = (value >> 16) & 0xFFFF;

  const dataBytes = [
    (lowWord >> 8) & 0xFF,
    lowWord & 0xFF,
    (highWord >> 8) & 0xFF,
    highWord & 0xFF
  ];

  const header = [
    DEVICE_ADDR, FUNC_CODE,
    (REG_START >> 8) & 0xFF, REG_START & 0xFF,
    (REG_COUNT >> 8) & 0xFF, REG_COUNT & 0xFF,
    DATA_BYTES
  ];

  const preCRC = [...header, ...dataBytes];
  const crc = crc16LE(preCRC);
  return [...preCRC, ...crc];
}

function parseResponse(arr) {
  if (arr.length < 8) return { valid: false, error: `长度不足(${arr.length})`, addr: 0, func: 0, regStart: 0, regCount: 0, crcValid: false };
  const addr = arr[0], func = arr[1];
  const regStart = (arr[2] << 8) | arr[3];
  const regCount = (arr[4] << 8) | arr[5];
  const expected = crc16LE(arr.slice(0, 6));
  const crcValid = expected[0] === arr[6] && expected[1] === arr[7];
  return { valid: crcValid && addr === DEVICE_ADDR && func === FUNC_CODE, addr, func, regStart, regCount, crcValid };
}

function formatHex(arr) {
  return arr.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

// ====== 自测 ======
function runSelfTests() {
  const lines = [];
  const pass = (s) => lines.push({ text: s, cls: 'pass' });
  const fail = (s) => lines.push({ text: s, cls: 'fail' });
  const info = (s) => lines.push({ text: s, cls: 'info' });

  let crcOk = true, modbusOk = true;

  info('════ CRC16 自测 ════');
  const crcTests = [
    { name: '2345Ω帧', data: [0x01,0x10,0x00,0x06,0x00,0x02,0x04,0x09,0x29,0x00,0x00], exp: [0xA1,0xD1] },
    { name: '15000Ω帧', data: [0x01,0x10,0x00,0x06,0x00,0x02,0x04,0x3A,0x98,0x00,0x00], exp: [0xFE,0xB2] },
    { name: '响应帧', data: [0x01,0x10,0x00,0x06,0x00,0x02], exp: [0xA1,0xC9] }
  ];
  for (const t of crcTests) {
    const r = crc16LE(t.data);
    const ok = r[0]===t.exp[0] && r[1]===t.exp[1];
    (ok ? pass : fail)(`${ok?'✅':'❌'} ${t.name} → 0x${r[0].toString(16).toUpperCase()}, 0x${r[1].toString(16).toUpperCase()}`);
    if (!ok) crcOk = false;
  }

  info('');
  info('════ Modbus 帧组装自测 ════');

  const modbusTests = [
    { name: '2345Ω', val: 2345, exp: '01 10 00 06 00 02 04 09 29 00 00 A1 D1' },
    { name: '15000Ω', val: 15000, exp: '01 10 00 06 00 02 04 3A 98 00 00 FE B2' },
    { name: '0Ω', val: 0, exp: null },
    { name: '1000Ω', val: 1000, exp: null },
    { name: '100000Ω', val: 100000, exp: null },
    { name: '0xFFFFFFFF', val: 0xFFFFFFFF, exp: null }
  ];
  for (const t of modbusTests) {
    const frame = buildFrame(t.val);
    const hex = formatHex(frame);
    if (t.exp) {
      const ok = hex === t.exp;
      (ok ? pass : fail)(`${ok?'✅':'❌'} ${t.name} → ${hex}`);
      if (!ok) modbusOk = false;
    } else {
      const ok = frame.length === 13;
      (ok ? pass : fail)(`${ok?'✅':'❌'} ${t.name} | len=${frame.length} | ${hex}`);
      if (!ok) modbusOk = false;
    }
  }

  info('');
  info('════ 响应解析自测 ════');
  const respOk = parseResponse([0x01,0x10,0x00,0x06,0x00,0x02,0xA1,0xC9]);
  if (respOk.valid && respOk.crcValid) pass('✅ 正常响应 CRC 校验通过');
  else { fail('❌ 正常响应解析失败'); modbusOk = false; }

  const badOk = parseResponse([0x01,0x10,0x00,0x06,0x00,0x02,0x00,0x00]);
  if (!badOk.crcValid) pass('✅ 错误CRC已正确检测');
  else { fail('❌ 错误CRC未被检测'); modbusOk = false; }

  return { lines, allOk: crcOk && modbusOk };
}

// ====== UI 逻辑 ======

const el = {};
document.addEventListener('DOMContentLoaded', () => {
  el.statusDot = document.getElementById('statusDot');
  el.portSelect = document.getElementById('portSelect');
  el.btnRefresh = document.getElementById('btnRefresh');
  el.btnConnect = document.getElementById('btnConnect');
  el.btnSend = document.getElementById('btnSend');
  el.btnClearLog = document.getElementById('btnClearLog');
  el.btnRunTests = document.getElementById('btnRunTests');
  el.btnToggleTest = document.getElementById('btnToggleTest');
  el.resistanceValue = document.getElementById('resistanceValue');
  el.presetGrid = document.getElementById('presetGrid');
  el.logContent = document.getElementById('logContent');
  el.testResults = document.getElementById('testResults');
  el.selfTestPanel = document.getElementById('selfTestPanel');

  init();
});

let connected = false;

// === 日志 ===
function log(type, data) {
  const time = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  const div = document.createElement('div');
  div.className = `log-entry ${type}`;

  if (type === 'tx') {
    div.innerHTML = `<span class="time">${time}</span><span class="label">TX ▶</span> <span class="data">${data}</span>`;
  } else if (type === 'rx') {
    div.innerHTML = `<span class="time">${time}</span><span class="label">RX ◀</span> <span class="data">${data}</span>`;
  } else if (type === 'system') {
    div.innerHTML = `<span class="time">${time}</span> ${data}`;
  } else if (type === 'error') {
    div.innerHTML = `<span class="time">${time}</span> ⚠ ${data}`;
  }

  el.logContent.appendChild(div);
  el.logContent.scrollTop = el.logContent.scrollHeight;
}

// === 串口列表 ===
async function refreshPorts() {
  try {
    const ports = await window.electronAPI.listPorts();
    el.portSelect.innerHTML = '<option value="">-- 选择串口 --</option>';
    if (ports.error) { log('error', `获取串口列表失败: ${ports.error}`); return; }
    if (ports.length === 0) {
      el.portSelect.innerHTML += '<option value="" disabled>无可用串口</option>';
      return;
    }
    ports.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.path;
      opt.textContent = `${p.path}${p.manufacturer ? ' - ' + p.manufacturer : ''}`;
      el.portSelect.appendChild(opt);
    });
    log('system', `检测到 ${ports.length} 个串口`);
  } catch (e) {
    log('error', `获取串口列表异常: ${e.message}`);
  }
}

// === 连接/断开 ===
async function doConnect() {
  if (connected) {
    log('system', '正在断开串口...');
    const result = await window.electronAPI.closePort();
    if (result.success) {
      connected = false;
      el.btnConnect.textContent = '连接';
      el.btnConnect.classList.remove('connected');
      el.statusDot.classList.remove('connected');
      el.btnSend.disabled = true;
      log('system', '串口已断开');
    } else {
      log('error', `断开失败: ${result.error}`);
    }
    return;
  }

  const comPath = el.portSelect.value;
  if (!comPath) { log('error', '请先选择串口'); return; }

  log('system', `正在连接 ${comPath}...`);
  try {
    const result = await window.electronAPI.openPort(comPath);
    if (result.success) {
      connected = true;
      el.btnConnect.textContent = '断开';
      el.btnConnect.classList.add('connected');
      el.statusDot.classList.add('connected');
      el.btnSend.disabled = false;
      log('system', `已连接 ${comPath} (9600/8/N/1)`);
    } else {
      log('error', `连接失败: ${result.error}`);
    }
  } catch (e) {
    log('error', `连接异常: ${e.message}`);
  }
}

// === 发送指令 ===
async function doSend() {
  if (!connected) { log('error', '请先连接串口'); return; }

  const value = parseInt(el.resistanceValue.value, 10);
  if (isNaN(value) || value < 0 || value > 0xFFFFFFFF) {
    log('error', '请输入有效的电阻值 (0 ~ 4294967295 Ω)');
    return;
  }

  try {
    const frame = buildFrame(value);
    const hex = formatHex(frame);
    log('tx', hex);

    const result = await window.electronAPI.sendData(frame);
    if (result.success) {
      // 不重复记录，tx 行已经有了
    } else {
      log('error', `发送失败: ${result.error}`);
    }
  } catch (e) {
    log('error', `帧组装失败: ${e.message}`);
  }
}

// === 按钮事件绑定 ===
function init() {
  refreshPorts();
  log('system', '程控电阻卡调试助手 v1.0 就绪');

  el.btnRefresh.addEventListener('click', refreshPorts);
  el.btnConnect.addEventListener('click', doConnect);
  el.btnSend.addEventListener('click', doSend);

  // 接收数据
  window.electronAPI.onSerialData((data) => {
    if (!Array.isArray(data) || data.length === 0) return;
    const hex = formatHex(data);
    log('rx', hex);

    try {
      const result = parseResponse(data);
      if (result.valid) {
        log('system', `✅ 响应正确: 寄存器写入确认, CRC校验通过`);
      } else if (data.length >= 8 && result.crcValid) {
        log('error', `响应内容异常: addr=${result.addr.toString(16)}, func=${result.func.toString(16)}`);
      } else if (data.length >= 8 && !result.crcValid) {
        log('error', '响应CRC校验失败');
      }
    } catch (e) { /* 忽略非Modbus数据 */ }
  });

  // 串口状态
  window.electronAPI.onSerialStatus((status) => {
    if (status.type === 'error') {
      log('error', `串口错误: ${status.message}`);
    } else if (status.type === 'closed') {
      connected = false;
      el.btnConnect.textContent = '连接';
      el.btnConnect.classList.remove('connected');
      el.statusDot.classList.remove('connected');
      el.btnSend.disabled = true;
      log('system', '串口已关闭');
    }
  });

  // 预设按钮
  el.presetGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-preset');
    if (!btn) return;
    el.resistanceValue.value = btn.dataset.value;
    el.resistanceValue.focus();
    el.resistanceValue.select();
  });

  // 清空日志
  el.btnClearLog.addEventListener('click', () => {
    el.logContent.innerHTML = '';
    log('system', '日志已清空');
  });

  // 自测面板折叠
  el.btnToggleTest.addEventListener('click', () => {
    el.selfTestPanel.classList.toggle('collapsed');
    const arrow = el.selfTestPanel.classList.contains('collapsed') ? '▸' : '▾';
    el.btnToggleTest.textContent = `🔬 自测验证 ${arrow}`;
  });

  // 运行自测
  el.btnRunTests.addEventListener('click', () => {
    el.testResults.innerHTML = '';
    const { lines, allOk } = runSelfTests();
    lines.forEach(l => {
      const div = document.createElement('div');
      div.className = `test-result-line ${l.cls}`;
      div.textContent = l.text;
      el.testResults.appendChild(div);
    });

    const summary = document.createElement('div');
    summary.className = `test-result-line ${allOk ? 'pass' : 'fail'}`;
    summary.style.marginTop = '6px';
    summary.style.borderTop = '1px solid #1e2a3a';
    summary.style.paddingTop = '6px';
    summary.textContent = allOk ? '🎉 全部自测通过！' : '⚠️ 存在失败项，请检查';
    el.testResults.appendChild(summary);
    el.testResults.scrollTop = el.testResults.scrollHeight;
  });

  // 回车发送
  el.resistanceValue.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSend();
  });
}
