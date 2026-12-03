"""Browser integration test; uses a network-free ChatGPT-like scroll container."""
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BOOKMARKLET = (ROOT / 'dist/bookmarklet.txt').read_text().strip()
HTML = b'''<!doctype html><html><head><style>
body{margin:0} main{height:400px;overflow-y:auto;scroll-behavior:smooth}
section{height:3000px} aside{height:70px;width:200px;overflow:auto}
</style></head><body><main data-app-action-timeline-scroll tabindex="0">
<section data-turn>Conversation</section></main><aside><div style="height:600px">Other</div></aside></body></html>'''

def run():
    with sync_playwright() as playwright:
        executable = os.getenv('CHROMIUM_PATH') or shutil.which('chromium')
        browser = playwright.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
        context = browser.new_context()
        context.route('https://scroll-sync.test/**', lambda route: route.fulfill(status=200, content_type='text/html', body=HTML))
        pages = [context.new_page() for _ in range(3)]
        errors = []
        for page in pages:
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto('https://scroll-sync.test/')

        def set_top(page, top):
            page.locator('main').evaluate('(node, top) => node.scrollTo({top, behavior:"instant"})', top)

        def expect_top(page, top):
            page.wait_for_function('top => Math.abs(document.querySelector("main").scrollTop - top) < 1', arg=top, timeout=5000)

        def toggle(page, enabled):
            # Execute the actual javascript: URL through Chromium's URL handler.
            page.evaluate('(url) => { location.href = url; }', BOOKMARKLET)
            page.wait_for_function('enabled => Boolean(window.chatScrollSync?.stop) === enabled', arg=enabled, timeout=5000)
            page.get_by_role('status').wait_for()

        a, b, c = pages
        for page, top in zip(pages, (100, 300, 500)):
            set_top(page, top)
            toggle(page, True)
        a.wait_for_timeout(150)
        # Scroll real input and check preserved offsets with no feedback loop.
        a.bring_to_front()
        a.mouse.move(100, 100)
        a.mouse.wheel(0, 200)
        for page, top in zip(pages, (300, 500, 700)):
            expect_top(page, top)
        a.wait_for_timeout(250)
        for page, top in zip(pages, (300, 500, 700)):
            expect_top(page, top)
        print('PASS: wheel scrolling, three tabs, initial offsets, no echo')

        # Reverse direction from a different tab.
        set_top(b, 400)
        for page, top in zip(pages, (200, 400, 600)):
            expect_top(page, top)
        print('PASS: bidirectional synchronization')

        # Keyboard input follows the same actual-delta path.
        b.bring_to_front()
        b.locator('main').focus()
        b.keyboard.press('ArrowDown')
        b.wait_for_function('document.querySelector("main").scrollTop > 400')
        b.wait_for_timeout(400)
        delta = b.locator('main').evaluate('node => node.scrollTop') - 400
        expect_top(a, 200 + delta)
        expect_top(c, 600 + delta)
        print('PASS: keyboard scrolling')

        # An unrelated scrolling element must not broadcast.
        b.locator('aside').evaluate('node => {node.scrollTop = 100;}')
        b.wait_for_timeout(250)
        expect_top(a, 200 + delta)
        print('PASS: unrelated scroll ignored')

        toggle(c, False)
        set_top(a, 500)
        expect_top(b, 700)
        expect_top(c, 600 + delta)
        set_top(c, 800)
        c.wait_for_timeout(250)
        expect_top(a, 500)
        expect_top(b, 700)
        print('PASS: toggle disables send and receive')

        # Re-enable and simulate replacement of the target in an SPA.
        toggle(c, True)
        b.locator('main').evaluate('node => {const next = node.cloneNode(true); node.replaceWith(next);}')
        b.wait_for_timeout(100)
        set_top(a, 600)
        expect_top(b, 100)
        expect_top(c, 900)
        print('PASS: re-enable and replaced scroll container')

        # End clamping must not send a false delta back.
        set_top(a, 2600)
        expect_top(b, 2100)
        expect_top(c, 2600)
        a.wait_for_timeout(250)
        expect_top(a, 2600)
        print('PASS: end clamping without feedback')

        c.reload()
        assert not c.evaluate('Boolean(window.chatScrollSync)')
        print('PASS: refresh disables synchronization')
        assert not errors, errors
        browser.close()

if __name__ == '__main__':
    run()
