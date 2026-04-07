import { app, shell, BrowserWindow, session, ipcMain, nativeImage, dialog } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { existsSync } from 'fs'
import { get as httpGet } from 'http'
import { dirname, join, resolve } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import keytar from 'keytar'

const KEYTAR_SERVICE_NAME = 'NovelForge-LLM'
const APP_DISPLAY_NAME = '写书姬'
const BACKEND_HEALTH_URL = 'http://127.0.0.1:54321/'
const BACKEND_EXECUTABLE_NAME = 'NovelForgeBackend'
const BACKEND_START_TIMEOUT_MS = 30000

const studioWindows = new Map<string, BrowserWindow>()
let backendProcess: ChildProcessWithoutNullStreams | null = null

function sleep(ms: number): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms))
}

function probeBackend(): Promise<boolean> {
  return new Promise((resolvePromise) => {
    const request = httpGet(BACKEND_HEALTH_URL, { timeout: 2000 }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
      response.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8')
        resolvePromise(response.statusCode === 200 && body.includes('Welcome to'))
      })
    })

    request.on('timeout', () => {
      request.destroy()
      resolvePromise(false)
    })
    request.on('error', () => resolvePromise(false))
  })
}

function getPackagedBackendExecutablePath(): string {
  const candidates = [
    resolve(process.resourcesPath, '..', 'backend', BACKEND_EXECUTABLE_NAME),
    resolve(process.resourcesPath, 'backend', BACKEND_EXECUTABLE_NAME)
  ]

  const matched = candidates.find((candidate) => existsSync(candidate))
  if (!matched) {
    throw new Error(`未找到打包后的后端可执行文件。已检查路径：${candidates.join(' , ')}`)
  }

  return matched
}

async function waitForBackendReady(timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await probeBackend()) {
      return
    }
    if (backendProcess && backendProcess.exitCode !== null) {
      throw new Error(`后端进程已提前退出，退出码：${backendProcess.exitCode}`)
    }
    await sleep(500)
  }

  throw new Error(`等待后端启动超时：${BACKEND_HEALTH_URL}`)
}

async function ensurePackagedBackendReady(): Promise<void> {
  if (!app.isPackaged) {
    return
  }

  if (await probeBackend()) {
    return
  }

  const executablePath = getPackagedBackendExecutablePath()

  backendProcess = spawn(executablePath, [], {
    cwd: dirname(executablePath),
    env: { ...process.env },
    stdio: 'pipe'
  })

  backendProcess.stdout.on('data', (chunk) => {
    console.log(`[backend] ${chunk.toString().trimEnd()}`)
  })
  backendProcess.stderr.on('data', (chunk) => {
    console.error(`[backend] ${chunk.toString().trimEnd()}`)
  })
  backendProcess.once('error', (error) => {
    console.error('Failed to start packaged backend:', error)
  })

  await waitForBackendReady(BACKEND_START_TIMEOUT_MS)
}

function stopPackagedBackend(): void {
  if (backendProcess && backendProcess.exitCode === null && !backendProcess.killed) {
    backendProcess.kill('SIGTERM')
  }
  backendProcess = null
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    title: APP_DISPLAY_NAME,
    icon: icon, // 为所有平台设置图标
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  // Modify Content Security Policy（允许访问后端和 GitHub API）
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; " +
          "script-src 'self' 'wasm-unsafe-eval'; " +
          "style-src 'self' 'unsafe-inline'; " +
          "connect-src 'self' http://127.0.0.1:54321 https://api.github.com"
        ]
      }
    })
  })
}

function openIdeasHome() {
  const key = `ideas-home`
  const existing = studioWindows.get(key)
  if (existing && !existing.isDestroyed()) { existing.focus(); return }
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    show: true,
    title: `${APP_DISPLAY_NAME} - 灵感工作台`,
    autoHideMenuBar: true,
    icon: icon,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false }
  })
  studioWindows.set(key, win)
  win.on('closed', () => studioWindows.delete(key))
  const hash = '#/ideas-home'
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'] + hash)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.novelforge.app')
  app.setName(APP_DISPLAY_NAME)
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(nativeImage.createFromPath(icon))
  }

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  // Securely handle API keys
  ipcMain.handle('secure:set-api-key', async (_, { id, apiKey }) => {
    try {
      await keytar.setPassword(KEYTAR_SERVICE_NAME, String(id), apiKey)
      return { success: true }
    } catch (error) {
      console.error('Failed to set API key:', error)
      return { success: false, error: (error as Error).message }
    }
  })

  ipcMain.handle('secure:get-api-key', async (_, { id }) => {
    try {
      const apiKey = await keytar.getPassword(KEYTAR_SERVICE_NAME, String(id))
      return { success: true, apiKey }
    } catch (error) {
      console.error('Failed to get API key:', error)
      return { success: false, error: (error as Error).message }
    }
  })

  ipcMain.handle('ideas:open-home', async () => { openIdeasHome(); return { success: true } })

  try {
    await ensurePackagedBackendReady()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    dialog.showErrorBox(APP_DISPLAY_NAME, `后端启动失败：${message}`)
    app.quit()
    return
  }

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  stopPackagedBackend()
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
