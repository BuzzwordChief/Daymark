"""Optional end-to-end checks for the packaged server.

Run with Python 3.13, Playwright and Chrome. All writes use a disposable workspace.
"""
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright, expect

from fixtures import ARCHIVE, load_app, seed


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
    click('.projectLink')
    trail('site/overview','#editChart')
    expect(page.locator('.lane.folded')).to_have_count(2)
    page.evaluate('scrollTo(0, 200)')
    before_scroll = page.evaluate('scrollY')
    assert before_scroll > 0
    click('.cardOpen')
    trail('site/card/20', '#editCard')
    page.go_back()
    trail('site/overview','#editChart')
    assert page.evaluate('scrollY') == before_scroll
    page.go_forward()
    trail('site/card/20', '#editCard')
    page.go_back()
    trail('site/overview','#editChart')
    click('[data-go="3"]')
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
    page.keyboard.press('Meta+Enter')
    at('site/email/sam')
    click('#convert')
    trail('site/new-card','trix-editor')
    click('#cancel')
    trail('site/email/sam','#convert')
    page.go_back()
    trail('site/docs/emails','[data-tab=Emails][aria-pressed=true]')
    click('[data-tab=Files]')
    click('.doc:has-text("Two pages.pdf")')
    trail('site/file/test-pdf','.pdfStage canvas')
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
    trail('site/file/test-pdf','.pdfStage canvas')
    expect(page.locator('#pdfCount')).to_have_text('2 / 2')
    page.reload()
    trail('site/file/test-pdf','.pdfStage canvas')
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
    expect(page.locator('#editarea trix-editor')).to_have_count(1)
    click('#addScope')
    trail('site/new-scope','[name=name]')
    click('#cancel')
    trail('site/chart-update','#saveChart')
    click('#saveChart')
    trail('site/overview','#editChart')
    click('[data-go="2"]')
    click('#create')
    trail('site/check-in','trix-editor')
    expect(page.locator('trix-editor')).to_have_count(3)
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


def verify_review(browser, url):
    """Regression cases for editing, navigation, shortcuts and imports."""
    page = browser.new_page(reduced_motion='reduce', viewport={'width': 1234, 'height': 660})
    page.set_default_timeout(10000)
    errors, dialogs, external = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def respond(dialog):
        if dialog.message.startswith('Permanently delete'):
            dialog.accept()
        else:
            dialogs.append(dialog.message)
            dialog.dismiss()

    page.on('dialog', respond)
    page.route('https://daymark-test.invalid/**', lambda route: (external.append(route.request.url), route.abort()))
    loc = page.locator

    def click(selector):
        loc(selector).first.click()

    def at(path):
        expect(page).to_have_url(url + '#' + path)

    def visit(path):
        # A fresh document has no synthesized history for this bookmark.
        page.goto('about:blank')
        page.goto(url + '#' + path)
        loc('#launcher').wait_for()
        at(path)

    visit('projects')
    click('.tileDocs')
    click('#create')
    page.fill('[name=title]', 'Strike round trip')
    click('trix-editor')
    # Exercise Trix's beforeinput path without touching the system clipboard.
    page.evaluate("""() => {
        const clip = new DataTransfer();
        clip.setData('text/plain', 'FirstLast');
        clip.setData('text/html','<p>First<img src="https://daymark-test.invalid/disallowed.png"><del>Last</del></p>');
        document.querySelector('trix-editor').dispatchEvent(new InputEvent('beforeinput',
          {inputType:'insertFromPaste', dataTransfer:clip, bubbles:true, cancelable:true}));
    }""")
    expect(loc('trix-editor del')).to_have_text('Last')
    expect(loc('trix-editor img')).to_have_count(0)
    assert '\uFFFC' not in page.evaluate('Writing.read(sheet).body')
    assert page.evaluate("Writing.clean('<s>S</s><strike>T</strike>')") == '<del>S</del><del>T</del>'
    page.keyboard.press('Control+Enter')
    at('site/docs')
    click('.doc:has-text("Strike round trip")')
    expect(loc('.readDoc del')).to_have_text('Last')
    click('#editDoc')
    expect(loc('trix-editor del')).to_have_text('Last')
    click('footer .primary')
    expect(loc('.readDoc del')).to_have_text('Last')
    assert not external, external

    click('#more')
    expect(loc('#popup button').first).to_be_focused()
    page.keyboard.press('Escape')
    expect(loc('#popup')).to_be_hidden()
    expect(loc('#more')).to_be_focused()
    click('#editDoc')
    click('#delete')
    at('site/docs')
    page.go_back()
    at('projects')

    visit('site/card/20')
    page.keyboard.press('Control+Enter')
    at('site/card/20')
    click('#setMark')
    page.keyboard.press('Escape')
    expect(loc('#markOptions')).to_be_hidden()
    at('site/card/20')
    page.keyboard.press('e')
    at('site/edit-card/20')
    expect(loc('input[name=title]')).to_have_value('Design homepage hero')
    assert not page.evaluate('sheet.dirty')
    click('#cancel')
    at('site/card/20')
    click('details.log summary')
    click('.detail .pinBtn')
    expect(loc('.detail .pinBtn')).to_have_attribute('aria-pressed','false')
    assert page.evaluate('document.querySelector("details.log").open')
    click('.detail .pinBtn')
    expect(loc('.detail .pinBtn')).to_have_attribute('aria-pressed','true')
    click('.tasklist input')
    expect(loc('#tally')).to_contain_text('2 / 5')
    expect(loc('.tasklist input').first).to_be_focused()
    page.go_back()
    at('site/board')
    expect(loc('.focused .stack')).to_have_css('display','grid')
    before = page.evaluate('db.pins')
    loc('.cardOpen').first.focus()
    page.keyboard.press('Control+p')
    assert not page.evaluate('busy')
    assert page.evaluate('db.pins') == before
    click('#create')
    page.fill('[name=quickTitle]', 'Unsaved quick capture')
    click('.unpin')
    expect(loc('.openPin')).to_have_count(1)
    expect(loc('[name=quickTitle]')).to_have_value('Unsaved quick capture')
    click('#details')
    expect(loc('input[name=title]')).to_have_value('Unsaved quick capture')
    click('footer .primary')
    at('site/board')
    expect(loc('.cardOpen').first).to_have_text('Unsaved quick capture')
    click('#home')
    click('.agendaCard')
    click('#editCard')
    click('#delete')
    at('projects')

    for slug in ['edit-scope/0', 'new-scope']:
        visit('site/' + slug)
        page.fill('input[name=name]', 'Changed '+slug)
        click('footer .primary')
        at('site/chart-update')
        expect(loc('.scopeEditor')).to_contain_text('Changed '+slug)
        click('#saveChart')
        at('site/overview')
        assert page.evaluate('name=>project.hills.some(h=>h.name===name)', 'Changed '+slug)
    click('#editChart')
    click('trix-editor')
    page.keyboard.type('Will clear')
    click('#addScope')
    click('#cancel')
    at('site/chart-update')
    page.evaluate("document.querySelector('#editarea trix-editor').editor.loadHTML('')")
    expect(loc('trix-editor')).to_have_text('')
    page.keyboard.press('Escape')
    at('site/overview')

    visit('site/docs')
    page.evaluate('''() => document.ondrop({target:document.body,preventDefault(){},
        dataTransfer:{types:[],files:[],items:[]}})''')
    expect(loc('#toast')).to_contain_text('Save the message in Outlook')
    page.evaluate('''() => document.ondrop({target:document.body,preventDefault(){},
        dataTransfer:{types:['Files'],files:[],items:[{webkitGetAsEntry:()=>({isDirectory:true})}]}})''')
    expect(loc('#toast')).to_contain_text('Folders cannot be imported')
    loc('#uploads').set_input_files([
        dict(name='msg', mimeType='text/plain', buffer=b'extensionless'),
        dict(name='empty.txt', mimeType='text/plain', buffer=b'')])
    expect(loc('#toast')).to_be_visible()
    expect(loc('#toast')).to_contain_text('1 of 2 added')
    expect(loc('#toast')).to_contain_text('empty.txt')
    expect(loc('.doc:has-text("msg")').first).to_contain_text('File')

    visit('site/docs')
    page.evaluate("""() => {
      window.renders=0;
      new MutationObserver(records=>{
        for(const record of records)for(const node of record.addedNodes)
          if(node.tagName==='CANVAS')window.renders++;
      }).observe(document.body,{subtree:true,childList:true});
    }""")
    click('.doc:has-text("Two pages")')
    expect(loc('.pdfStage canvas')).to_be_visible()
    # Wait longer than the viewer's resize debounce to catch a redundant paint.
    page.wait_for_timeout(300)
    assert page.evaluate('window.renders') == 1
    click('#pdfExpand')
    page.go_back()
    at('site/docs')
    assert page.evaluate("getComputedStyle(document.body).overflow !== 'hidden'")
    expect(loc('#pinToggle')).to_be_visible()
    page.go_forward()
    expect(loc('canvas')).to_be_visible()
    stage = loc('.pdfStage').element_handle()
    click('#pinToggle')
    count = loc('.openPin').count()
    click('.unpin')
    expect(loc('.openPin')).to_have_count(count - 1)
    if count > 1:
        expect(loc('.openPin').first).to_be_visible()
    assert stage.evaluate('el => el.isConnected')
    assert not dialogs, dialogs
    assert not errors, errors
    page.close()
    print('Review regressions passed:', url)


def verify_failures(browser, url):
    page = browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(10000)
    loc = page.locator

    def conflict():
        page.route('**/state', lambda r: r.fulfill(status=409, json='Newer workspace version'), times=1)

    page.goto(url+'#site/board')
    loc('#filter').click()
    page.fill('input[name=q]', 'review')
    loc('footer .primary').click()
    loc('#reset').wait_for()
    page.keyboard.press('c')
    page.fill('input[name=title]', 'Review retry')
    conflict()
    loc('footer .primary').click()
    expect(loc('#toast')).to_have_text('Newer workspace version')
    assert page.evaluate("query==='review'")
    loc('footer .primary').click()
    expect(page).to_have_url(url+'#site/board')
    assert page.evaluate("project.cards[0].stamps.map(s=>s.event)") == ['Filed']
    loc('.cardOpen').first.click()
    conflict()
    loc('[name=where]').select_option('3')
    expect(loc('#toast')).to_have_text('Newer workspace version')
    expect(loc('[name=where]')).to_have_value('0')
    assert not page.evaluate('sheet.dirty')
    page.route('**/state', lambda r: r.fulfill(
        status=500, content_type='text/html', body='<h1>Bad response</h1>'), times=1)
    loc('.pinBtn').last.click()
    expect(loc('#toast')).to_contain_text('HTTP 500')
    loc('button[data-go="3"]').click()
    expect(page).to_have_url(url+'#site/docs')
    page.route('**/pdf.mjs', lambda r: r.abort(), times=1)
    loc('.doc:has-text("Two pages")').click()
    expect(loc('.pdfNotice')).to_contain_text('Couldn’t preview')
    page.go_back()
    loc('.doc:has-text("Two pages")').click()
    expect(loc('.pdfStage canvas')).to_be_visible()
    page.close()
    print('Failure recovery passed:', url)


def main():
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome',headless=True)
        database = Path(work) / 'test.sqlite3'
        seed(load_app(), database)
        app = subprocess.Popen([sys.executable, str(ARCHIVE), '--db', str(database), '--no-browser'],
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        try:
            url = app.stdout.readline().strip().split()[-1] + '/'
            verify(browser, url)
            verify_review(browser, url)
            verify_failures(browser, url)
        finally:
            app.terminate()
            app.wait(timeout=5)
            browser.close()


if __name__ == '__main__':
    main()
