"""Optional end-to-end checks for the packaged server and file:// preview.

Run with Python 3.13, Playwright and Chrome. All writes use a disposable workspace.
"""
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


def verify(browser, url):
    page = browser.new_page(viewport={'width': 1360, 'height': 910})
    page.set_default_timeout(10000)
    errors, prompts = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: (prompts.append(d.message), d.dismiss()))

    def at(path):
        page.wait_for_url(url + '#' + path)

    def click(selector):
        page.locator(selector).first.click()

    def trail(path, selector):
        at(path)
        expect(page.locator(selector).first).to_be_visible()

    page.goto(url)
    trail('projects', '.projectTile')
    click('.tileDocs')
    click('[data-tab=Documents]')
    click('.doc:has-text("Website redesign brief")')
    trail('site/document/brief', '#editDoc')
    click('#editDoc')
    trail('site/edit-document/brief', 'trix-editor')
    expect(page.locator('trix-editor h1').first).to_have_text('What needs to change?')
    assert page.locator('trix-editor li').count() == 3
    for target in ['.paper','trix-editor']:
        expect(page.locator(target)).to_have_css('border-top-width', '0px')
        expect(page.locator(target)).to_have_css('box-shadow','none')
    page.go_back()
    trail('site/document/brief','#editDoc')
    page.go_back()
    trail('site/docs/documents', '[data-tab=Documents][aria-pressed=true]')
    page.go_forward()
    click('.docLink')
    trail('site/card/23', '#editCard')
    click('#openDoc')
    trail('site/document/brief','#editDoc')
    page.go_back()
    trail('site/card/23','#editCard')
    click('#editCard')
    trail('site/edit-card/23','trix-editor')
    page.go_back()
    click('#close')
    trail('site/document/brief','#editDoc')
    page.go_back()
    click('[data-tab=Emails]')
    click('.doc:has-text("wireframes")')
    click('.mailcard')
    page.go_back()
    trail('site/email/sam','#convert')
    click('#convert')
    trail('site/new-card','trix-editor')
    click('#cancel')
    trail('site/email/sam','#convert')
    page.go_back()
    trail('site/docs/emails','[data-tab=Emails][aria-pressed=true]')
    click('[data-tab=Files]')
    click('.doc:has-text("Homepage studies.pdf")')
    trail('site/file/website-study','.pdfStage canvas')
    expect(page.locator('#pdfCount')).to_have_text('1 / 2')
    click('[data-dir="1"]')
    expect(page.locator('#pdfCount')).to_have_text('2 / 2')
    expect(page.locator('.pdfStage')).to_have_attribute('aria-busy','false')
    click('[data-zoom="1"]')
    expect(page.locator('#pdfFit')).to_have_text('125%')
    click('#pdfExpand')
    expect(page.locator('#pdfExpand')).to_have_attribute('aria-pressed','true')
    page.keyboard.press('Escape')
    expect(page.locator('#pdfExpand')).to_have_attribute('aria-pressed','false')
    page.go_back()
    trail('site/docs/files','[data-tab=Files][aria-pressed=true]')
    page.go_forward()
    trail('site/file/website-study','.pdfStage canvas')
    expect(page.locator('#pdfCount')).to_have_text('2 / 2')
    page.reload()
    trail('site/file/website-study','.pdfStage canvas')
    page.go_back()
    trail('site/docs/files','[data-tab=Files][aria-pressed=true]')
    click('[data-tab=All]')
    click('#create')
    page.fill('[name=title]','Test document')
    click('trix-editor')
    click('[data-trix-attribute=bold]')
    page.keyboard.type('Keep this formatted.')
    page.go_back()
    at('site/new-document')
    expect(page.locator('trix-editor')).to_contain_text('Keep this formatted.')
    assert len(prompts) == 1, prompts
    click('footer .primary')
    trail('site/docs','.doc')
    click('.doc:has-text("Test document")')
    expect(page.locator('.readDoc strong')).to_have_text('Keep this formatted.')
    click('[data-go="1"]')
    click('#history')
    page.go_back()
    trail('site/overview','#editChart')
    click('#editChart')
    click('#addScope')
    trail('site/new-scope','[name=name]')
    click('#cancel')
    trail('site/chart-update','#saveChart')
    click('#saveChart')
    trail('site/overview','#editChart')
    click('[data-go="2"]')
    click('#create')
    trail('site/check-in','trix-editor')
    page.go_back()
    trail('site/check-ins','#create')
    click('[data-go="0"]')
    click('#settings')
    click('#newColumn')
    page.go_back()
    trail('site/settings','#newColumn')
    page.go_back()
    trail('site/board','#filter')
    click('#filter')
    page.fill('input[name=q]', 'homepage')
    click('footer .primary')
    click('.cardOpen')
    assert 'ME' not in page.locator('.post').inner_text()
    page.go_back()
    trail('site/board','#reset')
    expect(page.locator('#reset')).to_contain_text('homepage')
    click('#home')
    click('.openPin')
    page.go_back()
    trail('projects','.projectTile')
    page.keyboard.press('j')
    page.fill('.jumpSearch input','Website redesign brief')
    page.keyboard.press('Enter')
    trail('site/document/brief','#editDoc')
    page.go_back()
    trail('projects','.projectTile')
    page.emulate_media(reduced_motion='reduce')
    page.set_viewport_size({'width':390,'height':844})
    click('.tileDocs')
    assert not page.evaluate('document.documentElement.scrollWidth > innerWidth')
    assert page.evaluate('document.getAnimations().length') == 0
    assert len(prompts) == 1, prompts
    assert not errors, errors
    page.close()
    print('Passed:',url)


def main():
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome',headless=True)
        app = subprocess.Popen([sys.executable, str(ROOT/'Daymark.pyz'), '--demo',
                                '--db', str(Path(work)/'test.sqlite3'), '--no-browser'],
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        try:
            url = app.stdout.readline().strip().split()[-1] + '/'
            verify(browser, url)
            verify(browser, (ROOT/'Daymark-preview.html').as_uri())
        finally:
            app.terminate()
            app.wait(timeout=5)
            browser.close()


if __name__ == '__main__':
    main()
