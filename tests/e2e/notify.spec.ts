import { test, expect, _electron } from '@playwright/test'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

test('Notify end-to-end flow: vault, folder, notebook, ink, KaTeX, precision tools & settings', async () => {
  const tmp = await fs.mkdtemp(join(tmpdir(), 'notify-e2e-'))
  const appDataDir = join(tmp, 'appdata')
  const vaultDir = join(tmp, 'Vault')

  const electronApp = await _electron.launch({
    args: ['.'],
    env: { ...process.env, APPDATA: appDataDir }
  })

  try {
    const win = await electronApp.firstWindow()
    const pageErrors: string[] = []
    win.on('pageerror', (err) => pageErrors.push(err.message))

    await win.waitForSelector('h1')
    const initRes = await win.evaluate((v) => window.notifyAPI.vault.initVault(v), vaultDir)
    expect(initRes.ok).toBe(true)
    await win.reload()

    // 1. Create folder & blank notebook
    await win.waitForSelector('text=Your Notify Library is ready')
    await win.getByRole('button', { name: 'New Folder' }).click()
    await win.getByPlaceholder('e.g. Physical Chem Notes').fill('Physics Notes')
    await win.getByRole('button', { name: 'Create Folder' }).click()
    await expect(win.locator('text=Physics Notes')).toBeVisible()

    await win.getByRole('button', { name: 'New', exact: true }).click()
    await win.getByRole('menuitem', { name: 'New Blank Notebook' }).click()
    await win.getByPlaceholder('e.g. Electrochemistry Notes').fill('Mechanics')
    await win.getByRole('button', { name: 'Create Notebook' }).click()
    await win.locator('text=Mechanics').first().click()

    // 2. Draw a stroke & insert KaTeX equation
    await win.waitForSelector('text=Page 1')
    const canvasBox = await win.locator('canvas[data-layer="live-ink"]').first().boundingBox()
    expect(canvasBox).not.toBeNull()
    if (canvasBox) {
      await win.mouse.move(canvasBox.x + 80, canvasBox.y + 180)
      await win.mouse.down()
      await win.mouse.move(canvasBox.x + 260, canvasBox.y + 220, { steps: 6 })
      await win.mouse.up()
    }

    await win.getByLabel('More precision tools').click()
    await win.getByRole('button', { name: /Math \/ Chemistry/ }).click()
    await expect(win.locator('.katex').first()).toBeVisible()

    // 3. Open Settings & Shortcuts modals cleanly
    await win.getByLabel('Open Settings').click()
    await expect(win.locator('text=Vault & Backup')).toBeVisible()
    await win.getByLabel('Close settings').click()

    await win.getByLabel('Keyboard Shortcuts').click()
    await expect(win.locator('text=Keyboard Shortcuts & Power Tips')).toBeVisible()
    await win.getByLabel('Close shortcuts').click()

    expect(pageErrors).toEqual([])
  } finally {
    await electronApp.close()
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
