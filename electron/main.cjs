const { app, BrowserWindow, ipcMain, session } = require('electron');
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mid': 'audio/midi',
};

let localServer = null;

// Native Windows WinMM MIDI bridge (same OS API as PolyMeilex/Neothesia's midir backend)
const WINMM_PS_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class NeoWinMm {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct MIDIOUTCAPS {
    public ushort wMid;
    public ushort wPid;
    public uint vDriverVersion;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
    public string szPname;
    public ushort wTechnology;
    public ushort wVoices;
    public ushort wNotes;
    public ushort wChannelMask;
    public uint dwSupport;
  }

  [DllImport("winmm.dll")]
  public static extern uint midiOutGetNumDevs();

  [DllImport("winmm.dll", EntryPoint = "midiOutGetDevCapsW", CharSet = CharSet.Unicode)]
  public static extern uint midiOutGetDevCaps(uint uDeviceID, out MIDIOUTCAPS lpMidiOutCaps, uint cbMidiOutCaps);

  [DllImport("winmm.dll")]
  public static extern uint midiOutOpen(out IntPtr lphmo, uint uDeviceID, IntPtr dwCallback, IntPtr dwInstance, uint fdwOpen);

  [DllImport("winmm.dll")]
  public static extern uint midiOutShortMsg(IntPtr hmo, uint dwMsg);

  [DllImport("winmm.dll")]
  public static extern uint midiOutReset(IntPtr hmo);

  [DllImport("winmm.dll")]
  public static extern uint midiOutClose(IntPtr hmo);

  private static IntPtr _handle = IntPtr.Zero;
  private static int _openId = -1;

  public static string[] ListNames() {
    uint count = midiOutGetNumDevs();
    var list = new List<string>();
    uint cb = (uint)Marshal.SizeOf(typeof(MIDIOUTCAPS));
    for (uint i = 0; i < count; i++) {
      MIDIOUTCAPS caps;
      if (midiOutGetDevCaps(i, out caps, cb) == 0) {
        list.Add(caps.szPname ?? ("MIDI Out " + i));
      } else {
        list.Add("MIDI Out " + i);
      }
    }
    return list.ToArray();
  }

  public static uint Open(uint id) {
    if (_handle != IntPtr.Zero && _openId == (int)id) {
      return 0;
    }
    Close();
    IntPtr h = IntPtr.Zero;
    uint rc = midiOutOpen(out h, id, IntPtr.Zero, IntPtr.Zero, 0);
    if (rc == 0) {
      _handle = h;
      _openId = (int)id;
    }
    return rc;
  }

  public static void Send(uint msg) {
    if (_handle != IntPtr.Zero) {
      midiOutShortMsg(_handle, msg);
    }
  }

  public static void Reset() {
    if (_handle != IntPtr.Zero) {
      midiOutReset(_handle);
    }
  }

  public static void Close() {
    if (_handle != IntPtr.Zero) {
      try { midiOutReset(_handle); } catch {}
      try { midiOutClose(_handle); } catch {}
      _handle = IntPtr.Zero;
      _openId = -1;
    }
  }
}
"@

[Console]::Out.WriteLine("READY")
[Console]::Out.Flush()

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $trimmed = $line.Trim()
  if ($trimmed.Length -eq 0) { continue }

  if ($trimmed -eq "LIST") {
    $names = [NeoWinMm]::ListNames()
    $arr = @()
    for ($i = 0; $i -lt $names.Length; $i++) {
      $arr += @{ id = $i; name = [string]$names[$i] }
    }
    $json = if ($arr.Length -eq 0) { "[]" } elseif ($arr.Length -eq 1) { "[" + ($arr[0] | ConvertTo-Json -Compress) + "]" } else { ($arr | ConvertTo-Json -Compress) }
    $b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($json))
    [Console]::Out.WriteLine("LIST " + $b64)
    [Console]::Out.Flush()
  } elseif ($trimmed.StartsWith("OPEN ")) {
    $idVal = [uint32]$trimmed.Substring(5)
    $rc = [NeoWinMm]::Open($idVal)
    if ($rc -eq 0) {
      [Console]::Out.WriteLine("OK")
    } else {
      [Console]::Out.WriteLine("ERR " + $rc)
    }
    [Console]::Out.Flush()
  } elseif ($trimmed.StartsWith("MSG ")) {
    $msgVal = [uint32]$trimmed.Substring(4)
    [NeoWinMm]::Send($msgVal)
  } elseif ($trimmed -eq "RESET") {
    [NeoWinMm]::Reset()
  } elseif ($trimmed -eq "CLOSE") {
    [NeoWinMm]::Close()
  } elseif ($trimmed -eq "QUIT") {
    [NeoWinMm]::Close()
    break
  }
}
`;

let winmmProc = null;
let winmmReady = false;
let winmmBuffer = '';
let winmmQueue = [];

function shutdownWinMm() {
  if (winmmProc) {
    try {
      winmmProc.stdin.write('QUIT\n');
    } catch {
      // ignore
    }
    try {
      winmmProc.kill();
    } catch {
      // ignore
    }
    winmmProc = null;
    winmmReady = false;
  }
  while (winmmQueue.length > 0) {
    const item = winmmQueue.shift();
    item.resolve(null);
  }
}

function ensureWinMmProc() {
  if (process.platform !== 'win32') return null;
  if (winmmProc && !winmmProc.killed) return winmmProc;

  const encoded = Buffer.from(WINMM_PS_SCRIPT, 'utf16le').toString('base64');
  const proc = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
    {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    }
  );

  winmmProc = proc;
  winmmReady = false;
  winmmBuffer = '';

  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk) => {
    winmmBuffer += chunk;
    let nl = winmmBuffer.indexOf('\n');
    while (nl !== -1) {
      const line = winmmBuffer.slice(0, nl).trim();
      winmmBuffer = winmmBuffer.slice(nl + 1);
      nl = winmmBuffer.indexOf('\n');

      if (!line) continue;
      if (line === 'READY') {
        winmmReady = true;
        flushWinMmQueue();
        continue;
      }

      const waiter = winmmQueue.find((q) => q.sent);
      if (waiter) {
        winmmQueue = winmmQueue.filter((q) => q !== waiter);
        waiter.resolve(line);
        flushWinMmQueue();
      }
    }
  });

  proc.on('exit', () => {
    if (winmmProc === proc) {
      winmmProc = null;
      winmmReady = false;
      while (winmmQueue.length > 0) {
        const item = winmmQueue.shift();
        item.resolve(null);
      }
    }
  });

  proc.on('error', () => {
    if (winmmProc === proc) {
      winmmProc = null;
      winmmReady = false;
    }
  });

  return proc;
}

function flushWinMmQueue() {
  if (!winmmProc || !winmmReady) return;
  if (winmmQueue.some((q) => q.sent)) return;
  const next = winmmQueue[0];
  if (!next) return;
  next.sent = true;
  try {
    winmmProc.stdin.write(next.cmd + '\n');
  } catch {
    winmmQueue.shift();
    next.resolve(null);
    flushWinMmQueue();
  }
}

function sendWinMmCommand(cmd) {
  const proc = ensureWinMmProc();
  if (!proc) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      winmmQueue = winmmQueue.filter((q) => q !== entry);
      resolve(null);
      flushWinMmQueue();
    }, 6000);
    const entry = {
      cmd,
      sent: false,
      resolve: (val) => {
        clearTimeout(timer);
        resolve(val);
      },
    };
    winmmQueue.push(entry);
    flushWinMmQueue();
  });
}

function registerMidiIpc() {
  ipcMain.handle('midi:listOutputs', async () => {
    if (process.platform !== 'win32') return [];
    const resp = await sendWinMmCommand('LIST');
    if (!resp || !resp.startsWith('LIST ')) return [];
    try {
      const json = Buffer.from(resp.slice(5), 'base64').toString('utf8');
      const parsed = JSON.parse(json);
      return Array.isArray(parsed)
        ? parsed.filter((x) => x && Number.isInteger(x.id) && typeof x.name === 'string')
        : [];
    } catch {
      return [];
    }
  });

  ipcMain.handle('midi:openOutput', async (_event, deviceId) => {
    if (process.platform !== 'win32') return false;
    if (!Number.isInteger(deviceId) || deviceId < 0 || deviceId > 128) return false;
    const resp = await sendWinMmCommand(`OPEN ${deviceId}`);
    return resp === 'OK';
  });

  ipcMain.on('midi:send', (_event, bytes) => {
    if (process.platform !== 'win32' || !winmmProc || !winmmReady) return;
    if (!Array.isArray(bytes) || bytes.length < 1 || bytes.length > 3) return;
    const b0 = Number.isInteger(bytes[0]) ? Math.max(0, Math.min(255, bytes[0])) : 0;
    const b1 = bytes.length >= 2 && Number.isInteger(bytes[1]) ? Math.max(0, Math.min(255, bytes[1])) : 0;
    const b2 = bytes.length >= 3 && Number.isInteger(bytes[2]) ? Math.max(0, Math.min(255, bytes[2])) : 0;
    const packed = (b0 | (b1 << 8) | (b2 << 16)) >>> 0;
    try {
      winmmProc.stdin.write(`MSG ${packed}\n`);
    } catch {
      // ignore transient pipe errors
    }
  });

  ipcMain.on('midi:reset', () => {
    if (process.platform !== 'win32' || !winmmProc || !winmmReady) return;
    try {
      winmmProc.stdin.write('RESET\n');
    } catch {
      // ignore
    }
  });

  ipcMain.on('midi:closeOutput', () => {
    if (process.platform !== 'win32' || !winmmProc || !winmmReady) return;
    try {
      winmmProc.stdin.write('CLOSE\n');
    } catch {
      // ignore
    }
  });
}

function startStaticServer(distDir) {
  const rootDir = path.resolve(distDir);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const relative = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
        let filePath = path.resolve(rootDir, relative);

        // Protect against path traversal outside dist/
        if (!filePath.startsWith(rootDir + path.sep) && filePath !== rootDir) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }

        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(rootDir, 'index.html');
        }

        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
      } catch {
        res.writeHead(500);
        res.end('Server error');
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function createWindow() {
  // Automatically allow Web MIDI access for USB keyboards on Windows
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return permission === 'midi' || permission === 'midiSysex';
  });
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'midi' || permission === 'midiSysex');
  });

  const distDir = path.join(__dirname, '..', 'dist');
  const { server, port } = await startStaticServer(distDir);
  localServer = server;

  const win = new BrowserWindow({
    width: 1360,
    height: 820,
    minWidth: 940,
    minHeight: 620,
    title: 'Неотезия — Обучение',
    autoHideMenuBar: true,
    backgroundColor: '#FFF4F7',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  await win.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(() => {
  registerMidiIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  shutdownWinMm();
});

app.on('window-all-closed', () => {
  shutdownWinMm();
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
