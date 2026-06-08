# ⚡ 程控电阻卡调试助手

> VibeCoding 15分钟实战 — 从协议文档到可运行桌面应用

公司采购了一块串口程控电阻卡，只有通信协议文档，没有配套软件。传统方式手写调试工具至少 2 小时，用 AI 辅助编码，**一句话 15 分钟完成界面搭建、协议实现和自测验证**。

---

## 📸 界面截图

![主界面](https://internal-api-drive-stream.feishu.cn/space/api/box/stream/download/authcode/?code=N2NkNWViMmU2NmU1MDMzODc1YzRlNDJiOTEyZDJkNzNfOGI1MTdhMzM4NTBkNTE4ODQ4OGVlNzU0NmNjNTUxZDZfSUQ6NzY0OTAxOTEyMTY2NjY1NzIzM18xNzgwOTMzMTUwOjE3ODEwMTk1NTBfVjM)

---

## 🎯 功能概述

- **串口管理** — 自动检测可用 COM 口，一键连接/断开，波特率 9600/8/N/1
- **电阻设定** — 输入任意电阻值 (0 ~ 4,294,967,295 Ω)，通过 Modbus RTU 协议写入程控电阻卡
- **常用预设** — 内置 2345Ω / 10kΩ / 100kΩ 等一键快捷设定按钮
- **实时通讯日志** — 发送/接收数据十六进制实时显示，带时间戳和方向标识
- **CRC 校验** — 自动计算 CRC16-Modbus 校验码，响应帧自动验签
- **内置自测** — 无需硬件即可验证 CRC 算法和帧组装正确性

---

## 🛠 技术架构

```
resistor-card-debugger/
├── main.js              # Electron 主进程 — IPC 桥接
├── preload.js           # 安全预加载脚本 — contextBridge
├── src/
│   ├── crc16.js         # CRC16-Modbus 算法 (0xA001 多项式)
│   ├── modbus.js        # Modbus RTU 帧组装/解析
│   └── serial.js        # 串口通信封装 (serialport)
├── renderer/
│   ├── index.html       # 界面结构 — 示波器深色风格
│   ├── style.css        # 军工/工业仪器面板风格
│   └── renderer.js      # 渲染进程 — CRC/Modbus 内联算法 + UI 交互
├── test/
│   └── integration-test.js  # 集成测试 (11 用例)
└── package.json
```

### 技术栈

| 层级 | 技术 |
|------|------|
| 桌面框架 | Electron 28 |
| 串口通信 | `serialport` 12.x (Node.js 原生插件) |
| 通信协议 | Modbus RTU over RS-485 |
| 差错校验 | CRC16-Modbus (多项式 0xA001，小端序) |
| 进程隔离 | `contextIsolation: true` + `contextBridge` |
| 界面风格 | 深色工业示波器风 — `#0a0e14` 底色 + Share Tech Mono 等宽字体 |

---

## 📡 通信协议

基于 **Modbus RTU**，通过 RS-485 串口与程控电阻卡通信。

### 📋 厂家协议文档

![厂家协议文档](https://internal-api-drive-stream.feishu.cn/space/api/box/stream/download/authcode/?code=NzU3OTE0NTM4NTNhYTI0OTZiZDc1OGYyNTAyYzAxZTRfOGQxZWI5OGVmOWEyOTc4NTU3ODI5ZGU1MTlmYWM0NWVfSUQ6NzY0ODcwMDcxNTc2MjU2ODQzNV8xNzgwOTMzMTUwOjE3ODEwMTk1NTBfVjM)

> 协议要点：Modbus RTU 写寄存器指令、unsigned long 小端序数据格式、CRC16 低位在前发送

### 帧格式 (13 字节)

| 字节 | 字段 | 说明 |
|------|------|------|
| 0 | 设备地址 | `0x01` |
| 1 | 功能码 | `0x10` (写多个寄存器) |
| 2-3 | 起始寄存器 | `0x0006` (大端序) |
| 4-5 | 寄存器数量 | `0x0002` (2 个 16bit 寄存器) |
| 6 | 数据字节数 | `0x04` |
| 7-10 | 电阻值 | CDAB 布局 — 低16位寄存器在前，每个寄存器内大端序 |
| 11-12 | CRC16 | Modbus CRC 小端序 (多项式 0xA001) |

### CRC16 算法验证

```
2345Ω 发送帧 (前11字节): 01 10 00 06 00 02 04 09 29 00 00
  → CRC16 计算结果: A1 D1

15000Ω 发送帧 (前11字节): 01 10 00 06 00 02 04 3A 98 00 00
  → CRC16 计算结果: FE B2

响应帧 (前6字节): 01 10 00 06 00 02
  → CRC16 计算结果: A1 C9
```

值与厂家协议文档逐字节一致。

---

## 🚀 快速开始

### 环境要求

- Node.js ≥ 16
- Windows 10+（串口需要原生环境）

### 安装

```bash
cd resistor-card-debugger
npm install
```

> ⚠️ **国内用户注意**：Electron 二进制需要从 GitHub 下载，可能失败。
> 如遇到 `Cannot find module 'electron'`，运行：
> ```powershell
> .\install-electron-cn.ps1
> ```

### 运行

```bash
npm start
```

### 测试

```bash
npm test
```

无需连接硬件即可运行 CRC/Modbus 自测：

```
✅ CRC16: 2345Ω 发送帧 | 期望: [0xA1, 0xD1] | 实际: [0xA1, 0xD1]
✅ CRC16: 15000Ω 发送帧 | 期望: [0xFE, 0xB2] | 实际: [0xFE, 0xB2]
✅ 帧组装: 2345Ω | 01 10 00 06 00 02 04 09 29 00 00 A1 D1
✅ 帧组装: 15000Ω | 01 10 00 06 00 02 04 3A 98 00 00 FE B2
=== 结果: 11 通过, 0 失败 ===
```

---

## 🔐 安全设计

- ✅ 渲染进程与主进程完全隔离 (`contextIsolation: true`)
- ✅ 关闭 `nodeIntegration`，禁止渲染进程直接访问 Node API
- ✅ 串口操作通过 IPC (`ipcRenderer.invoke` / `ipcMain.handle`) 桥接
- ✅ 无外部网络请求，纯本地运行

---

## 📦 硬件信息

- **设备名称**: 程控电阻卡 (RS-485 Modbus RTU)
- **购买链接**: [淘宝链接](https://item.taobao.com/item.htm?id=822188322442)
- **通信方式**: RS-485 转串口 (USB)
- **协议**: Modbus RTU, 9600/8/N/1

---

## 🧪 VibeCoding 实践

本项目是一个 **15 分钟 VibeCoding 实战案例**：

1. **需求输入** — 一句话描述："做程控电阻卡调试工具，Modbus RTU 协议"
2. **AI 解析** — 读取厂家协议文档，理解 CRC16、帧格式、寄存器布局
3. **代码生成** — 一次性生成 Electron 桌面应用骨架 + CRC 算法 + Modbus 帧 + 串口 + UI
4. **自测验证** — 自动生成 11 个测试用例，逐字节比对厂家文档示例
5. **迭代修复** — Electron 安装路径、串口打开方式两轮快速修复

**传统开发时间**: ~2 小时 → **AI 辅助**: ~15 分钟

---

## 📄 License

MIT
