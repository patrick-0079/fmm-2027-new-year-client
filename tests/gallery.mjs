import { launch, watch, output } from './browser-support.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, offline: true })
  const errors = watch(p)
  await p.goto(new URL('../artifacts/preview.html', import.meta.url).href)
  const wait = (fn) => p.waitForFunction(fn)
  const key = (code) => p.keyboard.press(code)
  await wait(() => document.querySelector('#frame').naturalWidth > 1000)
  const thumbs = p.locator('nav button')
  const count = await thumbs.count()
  assert.ok(count >= 34)
  for (const title of [
    '按键指南',
    '星鲸飞过钟楼',
    '果酱与暖灯',
    '沿河逛夜市',
    '请开幕',
    '海边的新年',
    '沿灯河往下',
    '星轨游乐园',
    '矿洞里的光',
    '在海底散步',
    '从云上启航',
    '跳进一本书',
    '纸上的树梢',
    '星湾游园册',
    '画面与声音',
    '旅行背包',
    '灯市与爆竹',
    '新年快乐',
    '奶蛙憋不住了',
    '鲸吞万雷',
    '金蛇游春鞭',
    '冲天二踢脚',
    '星音麦克风',
    '星轨小火车',
    '檐下挂鞭',
    '仙女棒与锦鲤灯',
    '星夜鸣钟',
    '星河魔法师',
    '体型与比例',
    '像素织纹',
    '鎏金垂柳',
    '六角冰花',
    '锦绣牡丹',
    '流光风车',
    '你好 2027',
    '锦鲤花轮',
    '星光魔杖',
    '三脚架合影',
    '飞雪穿环',
    '五色风铃',
    '借景寻星',
    '雪夜踏星',
    '花灯与星河',
    '三楼的星空灯',
    '双喜盘炮',
    '步步高双响',
    '雪夜取景',
    '新年合影',
  ])
    assert.equal(await p.locator('nav [title="' + title + '"]').count(), 1)
  assert.equal(await p.locator('nav [title="长夜里的鲸"]').count(), 0)
  await p.screenshot({ path: output + 'offline-gallery.png' })
  await key('ArrowLeft')
  await p.waitForFunction((n) => document.querySelector('output').textContent.startsWith(n + ' /'), count)
  await key('ArrowRight')
  await key('/')
  assert.equal(await p.innerText('h2'), '按键指南')
  await key('Tab')
  await key('Tab')
  await key('Enter')
  assert.equal(await thumbs.count(), count + 1)
  assert.match(await p.innerText('h2'), /鲸/)
  for (let i = 0; i <= count; i++) {
    await key('ArrowRight')
    await p.evaluate(() => document.querySelector('#frame').decode())
    assert.deepEqual(
      await p.evaluate(() => {
        const img = document.querySelector('#frame')
        return [img.naturalWidth, img.naturalHeight]
      }),
      [1440, 810]
    )
  }
  await key('z')
  await wait(() => !!document.fullscreenElement)
  await p.click('#frame')
  await wait(() => !document.fullscreenElement)
  await key('m')
  await wait(() => document.querySelector('audio').currentTime > 0.18)
  await p.click('#listen')
  assert.equal(await p.evaluate(() => document.querySelector('audio').paused), true)
  await p.setViewportSize({ width: 768, height: 600 })
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log('PASS 离线图集', count, '张常规画面、隐藏画面、键盘翻页、全屏和音效试听')
} finally {
  await browser.close()
}
