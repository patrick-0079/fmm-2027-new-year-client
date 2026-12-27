import assert from 'node:assert/strict'

export async function checkUpdates(browser, site) {
  for (const [runtime, width, height] of [
    ['android', 360, 740],
    ['windows', 1280, 720],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: runtime === 'android' })
    const calls = () => page.evaluate(() => window.calls)
    const action = page.locator('#update-dialog .welcome-action')
    const wait = (label) =>
      page.waitForFunction(
        (label) => document.querySelector('#update-dialog strong')?.textContent.includes(label),
        label
      )
    await page.addInitScript((runtime) => {
      let status = 'idle'
      window.calls = []
      window.fmmNative = {
        listen(cb) {
          window.sendDevice = cb
          return () => {}
        },
        async request(command) {
          if (command.action === 'info') return JSON.stringify({ runtime, version: '2.1.0' })
          if (Object.keys(command).length !== 1) throw Error('unexpected inputs')
          window.calls.push(command.action)
          switch (command.action) {
            case 'updateCheck':
              status = window.outcome ?? 'available'
              break
            case 'updateDownload':
              status = 'downloading'
              break
            case 'updateStatus':
              status = window.finish ?? status
              break
            case 'updateInstall':
              status = runtime === 'android' && !window.granted ? 'permission' : 'opened'
              break
            case 'updatePermission':
              window.granted = true
              status = 'ready'
              break
            case 'updateCancel':
              status = 'idle'
              break
            default:
              throw Error('unexpected command')
          }
          return JSON.stringify({ phase: status, version: '2.2.0', size: 31457280, received: 15728640 })
        },
      }
    }, runtime)
    await page.goto(site)
    await page.waitForSelector('#check-update')
    assert.deepEqual(await calls(), [])
    await page.click('#check-update')
    await wait('新版本')
    assert.match(await page.innerText('#update-dialog p'), /2\.2\.0.*30\.0 MiB/)
    if (runtime === 'windows') {
      const rect = await action.boundingBox()
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height - 1)
      await page.waitForFunction(() => document.querySelector('#update-dialog .welcome-action:hover'))
      assert.equal(await action.evaluate((el) => getComputedStyle(el).transform), 'none')
      assert.deepEqual(await action.boundingBox(), rect)
    }
    await page.check('#update-dialog input')
    await action.click()
    await page.waitForSelector('#update-dialog progress:visible')
    assert.equal(await page.locator('#update-dialog progress').evaluate((p) => p.position), 0.5)
    await page.evaluate(() => window.sendDevice('back'))
    assert(await page.isHidden('#update-dialog'))
    assert.equal((await calls()).at(-1), 'updateCancel')
    await page.click('#check-update')
    await action.click()
    await page.evaluate(() => (window.finish = 'invalid'))
    await wait('校验不通过')
    assert(!(await calls()).includes('updateInstall'))
    await page.evaluate(() => {
      window.finish = 'ready'
      window.outcome = 'offline'
    })
    await action.click()
    await wait('离线游玩')
    await page.keyboard.press('Escape')
    assert(await page.isVisible('#choose-solo'))
    await page.evaluate(() => localStorage.removeItem('fmm.updates.last'))
    await page.reload()
    await page.waitForSelector('#check-update.available')
    assert.deepEqual(await calls(), ['updateCheck'])
    await page.click('#check-update')
    await page.evaluate(() => (window.finish = 'ready'))
    await action.click()
    await wait('校验通过')
    assert(!(await calls()).includes('updateInstall'))
    await page.locator('#update-dialog .welcome-answers button').first().click()
    await page.click('#check-update')
    await action.click()
    if (runtime === 'android') {
      await wait('系统设置')
      await action.click()
      await wait('校验通过')
      assert.equal((await calls()).filter((x) => x === 'updateInstall').length, 1)
      await action.click()
    }
    await wait('系统提示')
    await page.reload()
    await page.waitForSelector('#check-update')
    assert.deepEqual(await calls(), [], 'automatic checks must be rate limited')
    await page.close()
  }
  console.log('PASS offline default, opt-in, download cancellation, failed verification and explicit install')
}
