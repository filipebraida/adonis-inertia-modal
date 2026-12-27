import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright'

import { LAST, NAME, SHARED, WITH_PAIR, WITHOUT_PAIR } from './pages.ts'
import { serve } from './serve.ts'

const DIST = fileURLToPath(new URL('../.vitepress/dist/', import.meta.url))

let site: Awaited<ReturnType<typeof serve>>
let browser: Browser

before(async () => {
  site = await serve(DIST)
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  site?.close()
})

/** Opens a page in a fresh profile; the test fails on any error it logs, or request it should not make. */
async function open(
  path: string,
  options: BrowserContextOptions = {},
  prepare?: (page: Page) => Promise<unknown>
) {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (entry) => {
    if (entry.type() === 'error' || entry.type() === 'warning') errors.push(entry.text())
  })
  // Only the site's own files: no other domain, and no server behind the demo.
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(site.url) || url.includes('/users')) errors.push(`asked for ${url}`)
  })
  await prepare?.(page)
  await page.goto(site.url + path, { waitUntil: 'networkidle' })
  return {
    page,
    async done(known?: RegExp) {
      await context.close()
      assert.deepEqual(
        errors.filter((error) => !known?.test(error)),
        []
      )
    },
  }
}

const sides = async (page: Page) => ({
  react: await page.locator('.vp-doc [data-framework=react]').first().isVisible(),
  vue: await page.locator('.vp-doc [data-framework=vue]').first().isVisible(),
})
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('React shows until the reader chooses Vue, for the whole site', async () => {
  const { page, done } = await open(WITH_PAIR)
  assert.deepEqual(await sides(page), { react: true, vue: false })
  assert.equal(await page.locator('.framework-label').first().isVisible(), false)
  assert.equal(await button(page, 'React').getAttribute('aria-pressed'), 'true')

  await button(page, 'Vue').click()
  assert.deepEqual(await sides(page), { react: false, vue: true })
  assert.equal(await button(page, 'Vue').getAttribute('aria-pressed'), 'true')

  await page.reload({ waitUntil: 'networkidle' })
  assert.deepEqual(await sides(page), { react: false, vue: true })
  assert.equal(await button(page, 'Vue').getAttribute('aria-pressed'), 'true')

  await page.goto(site.url, { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Get started' }).click()
  await page.locator('.vp-doc [data-framework]').first().waitFor({ state: 'attached' })
  assert.deepEqual(await sides(page), { react: false, vue: true })
  await done()
})

test('a page without a pair has no switch', async () => {
  const { page, done } = await open(WITHOUT_PAIR)
  assert.equal(await button(page, 'Vue').count(), 0)
  await done()
})

test('without JavaScript both sides show, each with its name', async () => {
  const { page, done } = await open(WITH_PAIR, { javaScriptEnabled: false })
  assert.deepEqual(await sides(page), { react: true, vue: true })
  assert.equal(await page.locator('.framework-label').first().isVisible(), true)
  await done()
})

test('the switch works for the visit when storage is blocked', async () => {
  const { page, done } = await open(WITH_PAIR, {}, (it) =>
    it.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('blocked', 'SecurityError')
        },
      })
    })
  )
  assert.deepEqual(await sides(page), { react: true, vue: false })
  await button(page, 'Vue').click()
  assert.deepEqual(await sides(page), { react: false, vue: true })
  // VitePress reads the storage for its own dark mode, and logs that it cannot.
  await done(/blocked/)
})

const PAGES = (await readdir(DIST, { recursive: true }))
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => name.endsWith('.html') && name !== '404.html')
  .map((name) => name.replace(/(index)?\.html$/, ''))
const LOOK = {
  light: { page: '#ffffff', text: '#3f4a44', heading: '#18201b', link: '#1e4e25', code: '#eef2ef' },
  dark: { page: '#111613', text: '#c3ccc6', heading: '#eef2ef', link: '#93cda0', code: '#1b241f' },
}

/** Every text on screen whose contrast with what is behind it is below 4.5:1. */
const faintText = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const paint = (colors: string[]) => {
      canvas.clearRect(0, 0, 1, 1)
      for (const color of colors) {
        canvas.fillStyle = color
        canvas.fillRect(0, 0, 1, 1)
      }
      return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3)
    }
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((value) => {
        const part = value / 255
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const faint = new Set<string>()
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const element = texts.currentNode.parentElement!
      if (!texts.currentNode.nodeValue!.trim()) continue
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      const behind: string[] = []
      for (let at: Element | null = element; at; at = at.parentElement)
        behind.unshift(getComputedStyle(at).backgroundColor)
      const { color } = getComputedStyle(element)
      const [low, high] = [luminance(paint(behind)), luminance(paint([...behind, color]))].sort(
        (a, b) => a - b
      )
      const ratio = (high + 0.05) / (low + 0.05)
      if (ratio < 4.5)
        faint.add(
          `${ratio.toFixed(2)} ${color} ${element.className}: ${element.textContent!.trim().slice(0, 40)}`
        )
    }
    return [...faint]
  })

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the ${colorScheme} look has its colours and font, and text is easy to read`, async () => {
    const { page, done } = await open(WITH_PAIR, { colorScheme })
    const style = (selector: string, property: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property)
    const rgb = (hex: string) =>
      `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(', ')})`
    const look = LOOK[colorScheme]
    assert.equal(await style('body', 'background-color'), rgb(look.page))
    assert.equal(await style('.vp-doc p', 'color'), rgb(look.text))
    assert.equal(await style('.vp-doc h1', 'color'), rgb(look.heading))
    assert.equal(await style('.vp-doc p a', 'color'), rgb(look.link))
    assert.equal(await style('.vp-doc div[class*=language-]', 'background-color'), rgb(look.code))
    assert.match(await style('.vp-doc p', 'font-family'), /^"Public Sans Variable"/)
    assert.match(await style('.vp-doc pre code', 'font-family'), /^"JetBrains Mono Variable"/)
    assert.ok(await page.evaluate(() => document.fonts.check('16px "Public Sans Variable"')))
    assert.deepEqual(await faintText(page), [])
    for (const path of ['changelog', '']) {
      await page.goto(site.url + path, { waitUntil: 'networkidle' })
      assert.deepEqual(await faintText(page), [], path)
    }
    await done()
  })
}

test('no page scrolls sideways on a phone', async () => {
  const { page, done } = await open('', { viewport: { width: 390, height: 844 } })
  const wide: string[] = []
  for (const path of PAGES) {
    await page.goto(site.url + path, { waitUntil: 'load' })
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    if (extra > 0) wide.push(`${path}: ${extra}px`)
  }
  assert.deepEqual(wide, [])
  await done()
})

test('on a phone, the menus open with the keyboard', async () => {
  const { page, done } = await open(WITH_PAIR, { viewport: { width: 390, height: 844 } })
  await page.getByRole('button', { name: 'mobile navigation' }).focus()
  await page.keyboard.press('Enter')
  await page.locator('#VPNavScreen').getByRole('link', { name: 'Changelog' }).waitFor()
  await page.keyboard.press('Enter')
  await page.locator('#VPNavScreen').waitFor({ state: 'detached' })

  await button(page, 'Menu').focus()
  await page.keyboard.press('Enter')
  const sidebar = page.locator('#VPSidebarNav')
  await sidebar.getByRole('link', { name: 'Getting started' }).waitFor()
  assert.equal(await sidebar.evaluate((nav) => nav.parentElement!.classList.contains('open')), true)
  await done()
})

const LIVE = '[data-demo=live]'
const PANEL = 'dialog[open] .im-panel'
const row = (page: Page, id: number) => page.locator(`${LIVE} [data-user="${id}"]`)
const names = (page: Page) => page.locator(`${LIVE} .demo-name`).allInnerTexts()
const field = (page: Page) => page.getByLabel('Name', { exact: true })
/** Opens the modal with "Run it", and waits for it to stop moving. */
async function run(page: Page) {
  await button(page, 'Run it').click()
  await settled(page)
}
async function settled(page: Page) {
  await page.locator(PANEL).waitFor()
  await page.locator(PANEL).evaluate((it) => Promise.all(it.getAnimations().map((a) => a.finished)))
}
const closed = (page: Page) => page.locator('dialog').waitFor({ state: 'detached' })
const focused = (page: Page) =>
  page.evaluate(() => {
    const it = document.activeElement!
    return it.getAttribute('aria-label') ?? it.id ?? ''
  })

test('"Run it" opens the modal, and a save changes the row behind it', async () => {
  const { page, done } = await open('')
  await run(page)
  assert.equal(await page.getByRole('dialog', { name: 'Edit Lena Fischer' }).count(), 1)
  assert.equal(await focused(page), 'demo-name')
  assert.equal(await field(page).evaluate((it) => getComputedStyle(it).outlineStyle), 'solid')

  await field(page).fill('Lena Braun')
  assert.equal((await names(page))[0], 'Lena Fischer')
  await page.keyboard.press('Enter')
  await closed(page)
  assert.deepEqual(await names(page), ['Lena Braun', 'Marco Silva', 'Aiko Tanaka'])
  await done()
})

test('an empty name is refused in the modal, which stays', async () => {
  const { page, done } = await open('')
  await run(page)
  await field(page).fill(' ')
  await button(page, 'Save').click()
  await page.getByRole('alert').getByText('Enter a name.').waitFor()
  assert.equal(await field(page).inputValue(), ' ')
  assert.equal(await field(page).getAttribute('aria-invalid'), 'true')

  await field(page).fill('Lena Braun')
  await button(page, 'Save').click()
  await closed(page)
  assert.equal((await names(page))[0], 'Lena Braun')

  await run(page)
  assert.equal(await page.getByRole('alert').innerText(), '')
  await done()
})

for (const [way, close] of [
  ['Esc', (page: Page) => page.keyboard.press('Escape')],
  ['Cancel', (page: Page) => button(page, 'Cancel').click()],
  ['the close button', (page: Page) => button(page, 'Close').click()],
  ['a click outside', (page: Page) => page.mouse.click(8, 8)],
] as const) {
  test(`${way} closes the modal, changes nothing and gives the focus back`, async () => {
    const { page, done } = await open('')
    await button(page, 'Edit Marco Silva').click()
    await settled(page)
    await field(page).fill('Someone else')
    await close(page)
    await closed(page)
    assert.deepEqual(await names(page), ['Lena Fischer', 'Marco Silva', 'Aiko Tanaka'])
    assert.equal(await focused(page), 'Edit Marco Silva')
    await done()
  })
}

test('the page does not scroll, and its search does not open, behind the modal', async () => {
  const { page, done } = await open('')
  await run(page)
  const before = await page.evaluate(() => window.scrollY)
  await page.mouse.move(8, 400)
  await page.mouse.wheel(0, 600)
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(() => window.scrollY), before)

  await button(page, 'Save').focus()
  for (const keys of ['Control+k', '/']) {
    await page.keyboard.press(keys)
    await page.waitForTimeout(300)
    assert.equal(await page.locator('.VPLocalSearchBox').count(), 0, keys)
  }
  await page.keyboard.press('Escape')
  await closed(page)
  await page.keyboard.press('Control+k')
  await page.locator('.VPLocalSearchBox').waitFor()
  await done()
})

test('the field of the modal has the font of the site', async () => {
  const { page, done } = await open('')
  await run(page)
  assert.match(await field(page).evaluate((it) => getComputedStyle(it).fontFamily), /Public Sans/)
  await done()
})

test('two quick clicks open one modal', async () => {
  const { page, done } = await open('')
  await button(page, 'Run it').evaluate((it: HTMLElement) => {
    it.click()
    it.click()
  })
  await settled(page)
  await page.waitForTimeout(400)
  assert.equal(await page.locator('dialog').count(), 1)
  await done()
})

test('the demo leaves the address alone', async () => {
  const { page, done } = await open('')
  const address = page.url()
  await button(page, 'Edit Aiko Tanaka').click()
  await settled(page)
  assert.equal(page.url(), address)
  await page.keyboard.press('Escape')
  await closed(page)
  assert.equal(page.url(), address)
  await done()
})

test('leaving the home with the modal open leaves nothing behind, and it works again after', async () => {
  const { page, done } = await open('start/getting-started')
  await page.locator('.VPNavBarTitle a').click()
  await run(page)
  await page.goBack()
  await page.getByRole('heading', { level: 1, name: 'Getting started' }).waitFor()
  assert.equal(await page.locator('dialog').count(), 0)
  await page.mouse.wheel(0, 500)
  await page.waitForFunction(() => window.scrollY > 100)
  await page.goForward()
  await row(page, 3).waitFor()
  await run(page)
  await done()
})

test('the dark theme chosen on a light system reaches the demo and the modal', async () => {
  const { page, done } = await open('', { colorScheme: 'light' })
  await page.locator('.VPNavBarAppearance button').click()
  await run(page)
  await button(page, 'Save').focus()
  const surface = (selector: string) =>
    page.locator(selector).evaluate((it) => getComputedStyle(it).backgroundColor)
  assert.equal(await surface(LIVE), 'rgb(24, 32, 27)')
  assert.equal(await surface(PANEL), 'rgb(24, 32, 27)')
  await done()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the text of the modal is easy to read in the ${colorScheme} look`, async () => {
    const { page, done } = await open('', { colorScheme })
    await run(page)
    await field(page).fill('')
    await button(page, 'Save').click()
    await page.getByRole('alert').getByText('Enter a name.').waitFor()
    // The light over the code is still going out.
    await page.waitForFunction(() => document.getAnimations().length === 0)
    assert.deepEqual(await faintText(page), [])
    await done()
  })
}

for (const width of [1280, 390]) {
  test(`at ${width}px the page shows a still demo first, and does not jump`, async () => {
    const viewport = { width, height: 900 }
    const still = await open('', { viewport, javaScriptEnabled: false })
    const demo = still.page.locator('[data-demo=still]')
    assert.equal(await demo.getByText('Lena Fischer').isVisible(), true)
    const before = await demo.evaluate((it) => it.getBoundingClientRect().height)
    await still.done()

    const live = await open('', { viewport })
    await row(live.page, 3).waitFor()
    const after = await live.page.locator(LIVE).evaluate((it) => it.getBoundingClientRect().height)
    assert.ok(Math.abs(after - before) <= 1, `${before}px, then ${after}px`)
    await run(live.page)
    const box = (await live.page.locator(PANEL).boundingBox())!
    assert.ok(
      box.x >= 16 && box.x + box.width <= width - 16,
      `from ${box.x}px, ${box.width}px wide`
    )
    await live.done()
  })
}

test('a click on "Run it" before the demo loads is kept', async () => {
  const { page, done } = await open('', {}, (it) =>
    it.route('**/Live*.js', async (route) => {
      await new Promise((ready) => setTimeout(ready, 1500))
      await route.continue()
    })
  )
  // `open` waits for the demo: load again, and click at once.
  await page.reload({ waitUntil: 'load' })
  await page.waitForTimeout(300)
  await button(page, 'Run it').click()
  assert.equal(await page.locator(LIVE).count(), 0)
  await settled(page)
  await done()
})

for (const width of [390, 1000, 1280]) {
  test(`at ${width}px the switch stays in reach down the page, and keeps the place`, async () => {
    const { page, done } = await open(WITH_PAIR, { viewport: { width, height: 844 } })
    const heading = page.locator('.vp-doc h2').nth(3)
    await heading.evaluate((it) => window.scrollTo(0, it.getBoundingClientRect().top - 300))
    await page.waitForTimeout(300)
    const top = () => heading.evaluate((it) => it.getBoundingClientRect().top)
    const before = await top()
    const vue = button(page, 'Vue')
    assert.equal(await vue.count(), 1)
    const box = (await vue.boundingBox())!
    assert.ok(box.y >= 0 && box.y < 300, `the switch is at ${box.y}px`)
    const covered = await page.locator('.VPLocalNav button:visible').evaluateAll(
      (all, [left, right]) =>
        all.filter((it) => {
          const own = it.getBoundingClientRect()
          return own.left < right && own.right > left
        }).length,
      [(await button(page, 'React').boundingBox())!.x, box.x + box.width]
    )
    assert.equal(covered, 0)
    await vue.click()
    await page.waitForTimeout(300)
    assert.equal((await sides(page)).vue, true)
    assert.ok(Math.abs((await top()) - before) < 3, `from ${before}px to ${await top()}px`)
    await done()
  })
}

test('what the shared text names shows for Vue too', async () => {
  const { page, done } = await open(WITH_PAIR)
  await button(page, 'Vue').click()
  for (const [path, code] of SHARED) {
    await page.goto(site.url + path, { waitUntil: 'networkidle' })
    const shown = await page
      .locator('.vp-doc pre')
      .evaluateAll((all) => all.filter((it) => it.checkVisibility()).map((it) => it.textContent))
    assert.ok(
      shown.some((text) => text!.includes(code)),
      `${path}: ${code}`
    )
  }
  await done()
})

test('the demo runs on a plain http address, which has no crypto.randomUUID', async () => {
  const { page, done } = await open('', {}, (it) =>
    it.addInitScript(() => Reflect.deleteProperty(Crypto.prototype, 'randomUUID'))
  )
  await run(page)
  await done()
})

/** The names of the animations running inside an element, one frame at a time, for a second. */
const motion = (page: Page) =>
  page.evaluate(async () => {
    const seen = new Set<string>()
    const until = performance.now() + 1000
    while (performance.now() < until) {
      for (const animation of document.querySelector('.home')!.getAnimations({ subtree: true }))
        if (animation.id) seen.add(animation.id)
      await new Promise(requestAnimationFrame)
    }
    return [...seen].sort()
  })

test('"Run it" sits beside the page it changes, which scrolls with the rest', async () => {
  const { page, done } = await open('')
  const run = (await button(page, 'Run it').boundingBox())!
  const demo = (await page.locator(LIVE).boundingBox())!
  assert.ok(run.x > demo.x && run.y < demo.y && demo.y - run.y < 100)
  await page.evaluate(() => window.scrollBy(0, 400))
  assert.equal(Math.round((await page.locator(LIVE).boundingBox())!.y), Math.round(demo.y - 400))
  await done()
})

test('a run lights the code, and a save lights the row', async () => {
  const { page, done } = await open('')
  await button(page, 'Run it').click()
  assert.deepEqual(await motion(page), ['line'])
  await field(page).fill('Lena Braun')
  await page.keyboard.press('Enter')
  assert.ok((await motion(page)).includes('saved'))
  await done()
})

test('with reduced motion the demo works and nothing moves', async () => {
  const { page, done } = await open('', { reducedMotion: 'reduce' })
  await button(page, 'Run it').click()
  assert.deepEqual(await motion(page), [])
  assert.equal(await page.locator(PANEL).evaluate((it) => it.getAnimations().length), 0)
  await field(page).fill('Lena Braun')
  await page.keyboard.press('Enter')
  assert.deepEqual(await motion(page), [])
  assert.equal((await names(page))[0], 'Lena Braun')
  await done()
})

test('the menu shows every page, with nothing to open', async () => {
  const { page, done } = await open(WITH_PAIR)
  const menu = page.locator('#VPSidebarNav')
  const links = menu.getByRole('link')
  assert.ok((await links.count()) >= PAGES.length - 1)
  for (const link of await links.all()) assert.equal(await link.isVisible(), true)
  assert.equal(await menu.locator('.collapsible').count(), 0)
  await done()
})

test('the search box has one frame when it is focused', async () => {
  const { page, done } = await open(WITH_PAIR)
  await page.keyboard.press('Control+k')
  const input = page.locator('.VPLocalSearchBox input')
  await input.waitFor()
  assert.equal(await input.evaluate((it) => it === document.activeElement), true)
  assert.equal(await input.evaluate((it) => getComputedStyle(it).outlineStyle), 'none')
  await done()
})

test('the menu shows the line of the page that opens', async () => {
  const { page, done } = await open(LAST.path, {
    viewport: { width: 1280, height: 800 },
  })
  const current = page.locator('.VPSidebarItem.is-active', { hasText: LAST.text }).last()
  const inSight = async (line: typeof current) => {
    const box = (await line.boundingBox())!
    return box.y >= 64 && box.y + box.height <= 800
  }
  assert.equal(await inSight(current), true)
  assert.equal(await page.evaluate(() => window.scrollY), 0)

  await page.locator('.VPNavBar').getByRole('link', { name: 'Docs', exact: true }).click()
  await page.waitForURL('**/start/getting-started')
  await page.waitForTimeout(300)
  const first = page.locator('.VPSidebarItem.is-active', { hasText: 'Getting started' }).last()
  assert.equal(await inSight(first), true)
  await done()
})

test('a page can be copied and seen as Markdown', async () => {
  const { page, done } = await open(WITH_PAIR, {
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const source = await readFile(`${DIST}${WITH_PAIR}.md`, 'utf8')
  await button(page, 'Copy page as Markdown').click()
  await page.getByRole('status').getByText('Copied').waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), source)
  const view = page.getByRole('link', { name: 'View as Markdown' })
  assert.ok((await view.getAttribute('href'))!.endsWith(`/${WITH_PAIR}.md`))
  await done()
})

test('a page that cannot be fetched is not copied', async () => {
  const { page } = await open(WITH_PAIR, {
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  await page.evaluate(() => navigator.clipboard.writeText('before'))
  await page.route('**/*.md', (route) => route.fulfill({ status: 404, body: 'Not found' }))
  await button(page, 'Copy page as Markdown').click()
  await page.getByRole('status').getByText('Could not copy').waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'before')
  await page.context().close()
})

test(
  'the home leads a coding agent to its page',
  { skip: 'needs start/coding-agents' },
  async () => {
    const { page, done } = await open('')
    const section = page.locator('.home-agents')
    assert.match((await section.textContent())!, /SKILL\.md/)
    const index = await section.getByRole('link', { name: 'llms.txt' }).getAttribute('href')
    assert.ok(index!.endsWith(`/${NAME}/llms.txt`))
    await section.getByRole('link', { name: /coding agents/i }).click()
    await page.waitForURL('**/start/coding-agents')
    await done()
  }
)
