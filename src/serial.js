const { SerialPort } = require('serialport');

const DEFAULT_OPTIONS = {
  baudRate: 9600,
  dataBits: 8,
  parity: 'none',
  stopBits: 1,
  autoOpen: false
};

let port = null;
let onDataCallback = null;
let onStatusCallback = null;

async function listPorts() {
  try {
    const ports = await SerialPort.list();
    return ports.map(p => ({
      path: p.path,
      manufacturer: p.manufacturer || '',
      serialNumber: p.serialNumber || '',
      pnpId: p.pnpId || '',
      friendlyName: p.friendlyName || p.path
    }));
  } catch (err) {
    return { error: err.message };
  }
}

function openPort(comPath, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      // 先关闭旧连接
      if (port) {
        try { port.close(() => {}); } catch (_) {}
        port = null;
      }

      const opts = { ...DEFAULT_OPTIONS, ...options, path: comPath };

      port = new SerialPort(opts);

      port.on('open', () => {
        port.on('data', (data) => {
          if (onDataCallback) {
            onDataCallback(Buffer.isBuffer(data) ? Array.from(data) : Array.from(data));
          }
        });

        port.on('error', (err) => {
          if (onStatusCallback) onStatusCallback({ type: 'error', message: err.message });
        });

        port.on('close', () => {
          port = null;
          if (onStatusCallback) onStatusCallback({ type: 'closed', message: '串口已关闭' });
        });

        resolve({ success: true, path: comPath, options: opts });
      });

      port.on('error', (err) => {
        port = null;
        reject(err);
      });

      // 手动打开
      port.open((err) => {
        if (err) { port = null; reject(err); }
        // 'open' 事件会触发 resolve
      });
    } catch (err) {
      reject(err);
    }
  });
}

function closePort() {
  return new Promise((resolve) => {
    if (port && port.isOpen) {
      port.close((err) => {
        if (err) { resolve({ success: false, error: err.message }); }
        else { port = null; resolve({ success: true }); }
      });
    } else {
      port = null;
      resolve({ success: true, message: '串口未打开' });
    }
  });
}

function sendData(data) {
  return new Promise((resolve, reject) => {
    if (!port || !port.isOpen) {
      reject(new Error('串口未打开')); return;
    }
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    port.write(buffer, (err) => {
      if (err) { reject(err); return; }
      port.drain((err2) => {
        if (err2) reject(err2);
        else resolve({ success: true, length: buffer.length });
      });
    });
  });
}

function onData(cb) { onDataCallback = cb; }
function onStatus(cb) { onStatusCallback = cb; }
function isOpen() { return port ? port.isOpen : false; }

module.exports = { listPorts, openPort, closePort, sendData, onData, onStatus, isOpen };
