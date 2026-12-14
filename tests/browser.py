"""Optional end-to-end checks for the packaged server.

Run with Python 3.13, Playwright and Chrome. All writes use a disposable workspace.
"""
from base64 import b64decode
from pathlib import Path
from urllib.parse import unquote
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright, expect

from fixtures import (
    ARCHIVE, load_app, sample_docx, sample_eml_with_table_and_attachments,
    sample_xlsx, seed, two_page_pdf,
)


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
    trail('site/file/test-pdf','iframe.nativePDF')
    expect(page.locator('.nativePDF')).to_have_attribute('src','/preview/test-pdf')
    expect(page.get_by_role('link', name='Open in new tab')).to_have_attribute('target','_blank')
    page.go_back()
    trail('site/docs/files','[data-tab=Files][aria-pressed=true]')
    page.go_forward()
    trail('site/file/test-pdf','iframe.nativePDF')
    page.reload()
    trail('site/file/test-pdf','iframe.nativePDF')
    page.go_back()
    trail('site/docs/files','[data-tab=Files][aria-pressed=true]')
    click('[data-tab=All]')
    click('#create')
    page.fill('[name=title]','Test document')
    click('trix-editor')
    click('[data-trix-attribute=bold]')
    page.keyboard.type('Keep this formatted.')
    page.go_back()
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
    trail('site/chart-update','#quickEdit [name=name]')
    click('#cancelEdit')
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
    trail('site/board','#quickEdit [name=days]')
    page.keyboard.press('Escape')
    click('#addColumn')
    expect(page.locator('#quickEdit')).to_be_visible()
    page.keyboard.press('Escape')
    trail('site/board','#filter')
    click('#filter')
    page.fill('input[name=q]', 'homepage')
    expect(page.locator('.card')).to_have_count(1)
    page.keyboard.press('Escape')
    expect(page.locator('#filters')).to_be_hidden()
    click('.cardOpen')
    expect(page.locator('.post, .stampInk, #setMark')).to_have_count(0)
    page.go_back()
    trail('site/board','#reset')
    expect(page.locator('#reset')).to_contain_text('homepage')
    click('#home')
    click('#pinToggle')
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
    assert not prompts,prompts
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
    expect(loc('.readDoc del')).to_have_text('Last')
    click('#editDoc')
    expect(loc('trix-editor del')).to_have_text('Last')
    click('#editDoc')
    expect(loc('.readDoc del')).to_have_text('Last')
    assert not external, external

    document_url = page.url
    click('#editProject')
    at('site/rename')
    page.keyboard.press('Escape')
    expect(page).to_have_url(document_url)
    click('#editDoc')
    click('#delete')
    at('site/docs')
    page.go_back()
    at('projects')

    visit('site/card/20')
    page.keyboard.press('Control+Enter')
    at('site/card/20')
    click('.detail .goldBtn')
    expect(loc('.detail .goldBtn')).to_have_attribute('aria-pressed', 'true')
    page.keyboard.press('g')
    expect(loc('.detail .goldBtn')).to_have_attribute('aria-pressed', 'false')
    at('site/card/20')
    page.keyboard.press('e')
    at('site/edit-card/20')
    expect(loc('input[name=title]')).to_have_value('Design homepage hero')
    assert not page.evaluate('sheet.dirty')
    click('#cancel')
    at('site/card/20')
    card_title = loc('.subject').element_handle()
    click('.detail .pinBtn')
    expect(loc('.detail .pinBtn')).to_have_attribute('aria-pressed','false')
    assert card_title.evaluate('el => el.isConnected')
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
    click('#pinToggle')
    click('.unpin')
    expect(loc('.openPin')).to_have_count(1)
    expect(loc('[name=quickTitle]')).to_have_value('Unsaved quick capture')
    click('#details')
    expect(loc('input[name=title]')).to_have_value('Unsaved quick capture')
    click('footer .primary')
    at('site/board')
    expect(loc('.cardOpen').first).to_have_text('Unsaved quick capture')
    click('#home')
    click('.agendaRow:has-text("Design homepage hero")')
    click('#editCard')
    click('#delete')
    at('projects')

    for slug in ['edit-scope/0', 'new-scope']:
        page.goto('about:blank')
        page.goto(url + '#site/' + slug)
        page.fill('#quickEdit input[name=name]', 'Changed '+slug)
        click('#quickEdit .primary')
        at('site/chart-update')
        expect(loc('.scopeEditor')).to_contain_text('Changed '+slug)
        click('#saveChart')
        at('site/overview')
        assert page.evaluate('name=>project.hills.some(h=>h.name===name)', 'Changed '+slug)
    click('#editChart')
    click('trix-editor')
    page.keyboard.type('Will clear')
    click('#addScope')
    click('#cancelEdit')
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
    click('.doc:has-text("Two pages")')
    expect(loc('iframe.nativePDF')).to_be_visible()
    page.go_back()
    at('site/docs')
    expect(loc('#pinToggle')).to_be_visible()
    page.go_forward()
    stage = loc('.nativePDF').element_handle()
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
    page.keyboard.press('Enter')
    expect(loc('#filters')).to_be_hidden()
    loc('#reset').wait_for()
    page.keyboard.press('c')
    page.fill('input[name=title]', 'Review retry')
    conflict()
    loc('footer .primary').click()
    expect(loc('#toast')).to_have_text('Newer workspace version')
    assert page.evaluate("query==='review'")
    loc('footer .primary').click()
    expect(page).to_have_url(url+'#site/board')
    assert page.evaluate("project.cards.filter(c=>c.title==='Review retry').length") == 1
    assert page.evaluate("!project.cards[0].stamps")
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
    loc('.doc:has-text("Two pages")').click()
    expect(loc('iframe.nativePDF')).to_be_visible()
    expect(loc('a[download]')).to_have_attribute('href','/download/test-pdf')
    page.close()
    print('Failure recovery passed:', url)


def verify_graph_and_filters(browser, url):
    page = browser.new_page(viewport={'width': 1320, 'height': 820}, reduced_motion='reduce')
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    loc = page.locator
    page.goto(url+'#site/overview')
    expect(loc('.scopeName')).to_have_count(5)
    assert page.evaluate('''() => {
      const area=document.querySelector('.graph').getBoundingClientRect();
      const names=Array.from(document.querySelectorAll('.scopeName'),el=>el.getBoundingClientRect());
      const obstructions=Array.from(document.querySelectorAll('.sky > g,.pennant path,.marker .ring'),
        el=>el.getBoundingClientRect());
      return names.every((r,i)=>r.width>0&&r.left>=area.left&&r.right<=area.right&&
        r.top>=area.top&&r.bottom<=area.bottom&&names.slice(i+1).concat(obstructions)
          .every(o=>r.left>=o.right||r.right<=o.left||r.top>=o.bottom||r.bottom<=o.top));
    }''')
    page.evaluate('''() => {
      const p=project;
      p.hills.forEach((h,i)=>{h.pos=50;h.name='Planning '+i});
      p.hills[3].name='W'.repeat(140);
      p.history[0].hills=structuredClone(p.hills);
      render();
    }''')
    for width in (1320, 360):
        page.set_viewport_size(dict(width=width,height=820))
        expect(loc('.pointNumber')).to_have_count(5)
        expect(loc('.scopeKey')).to_be_visible()
        expect(loc('.scopeKey')).to_contain_text('W'*140)
        assert page.evaluate('''() => {
          const points=Array.from(document.querySelectorAll('.pointNumber'),el=>el.getBoundingClientRect());
          return document.documentElement.scrollWidth<=innerWidth &&
            points.every((r,i)=>points.slice(i+1).every(o=>
              r.left>=o.right||r.right<=o.left||r.top>=o.bottom||r.bottom<=o.top));
        }''')
    loc('#history').click()
    expect(loc('.snapshot .scopeKey')).to_be_visible()
    page.go_back()
    loc('.scopeKey .scope').first.click()
    expect(page).to_have_url(url+'#site/scope/0')
    loc('#scopeBoard').click()
    expect(page).to_have_url(url+'#site/board')
    expect(loc('#reset')).to_contain_text('Planning 0')
    loc('#reset').click()
    expect(loc('.card')).to_have_count(7)
    before=page.evaluate('history.length')
    loc('#filter').click()
    expect(loc('[name=q]')).to_be_focused()
    expect(loc('#pageSheet')).to_be_hidden()
    expect(loc('#filters')).to_be_in_viewport()
    loc('[name=q]').fill('review')
    expect(loc('.card')).to_have_count(2)
    expect(loc('#matchCount')).to_have_text('2 cards')
    loc('[name=label]').select_option('Test')
    loc('[name=scope]').select_option('2')
    expect(loc('.card')).to_have_count(1)
    expect(loc('.cardOpen')).to_have_text('Review feedback')
    assert page.evaluate('''() => document.querySelector('#filters').getBoundingClientRect().bottom
      < document.querySelector('.card').getBoundingClientRect().top''')
    loc('[name=q]').fill('missing')
    expect(loc('#matchCount')).to_have_text('No matching cards')
    loc('#clear').click()
    expect(loc('.card')).to_have_count(7)
    loc('[name=q]').fill('Later')
    expect(loc('[data-lane="-1"] .cardOpen')).to_be_visible()
    loc('.projecthead').click(position={'x':3,'y':5})
    expect(loc('#filters')).to_be_hidden()
    expect(page).to_have_url(url+'#site/board')
    assert page.evaluate('history.length')==before
    loc('.cardOpen').click()
    page.go_back()
    expect(loc('#reset')).to_contain_text('Later')
    loc('#reset').click()
    expect(loc('.lane.folded')).to_have_count(2)
    loc('#create').click()
    loc('[name=quickTitle]').fill('Pending draft')
    loc('#filter').click()
    expect(loc('#filters')).to_be_hidden()
    expect(loc('[name=quickTitle]')).to_have_value('Pending draft')
    page.route('**/state', lambda r: r.fulfill(status=409, json='Newer workspace version'), times=1)
    loc('#status').click()
    loc('#popup button:has-text("At risk")').click()
    expect(loc('#toast')).to_have_text('Newer workspace version')
    expect(loc('#status')).to_have_text('Set status')
    loc('#status').click()
    loc('#popup button:has-text("On track")').click()
    expect(loc('#status')).to_have_text('On track')
    expect(loc('[name=quickTitle]')).to_have_value('Pending draft')
    loc('#dismiss').click()
    loc('#home').click()
    expect(loc('[data-project="site"]')).to_have_attribute('data-status', 'On track')
    assert page.evaluate('document.getAnimations().length') == 0
    assert not errors,errors
    page.close()
    print('Hill labels and live board filters passed:',url)


def verify_popovers(browser, url):
    """Short edits stay local and never submit the form behind them."""
    page = browser.new_page(viewport={'width': 1200, 'height': 740}, color_scheme='light')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(4700)
    loc = page.locator
    pop = loc('#quickEdit')
    name = pop.locator('input[name=name]')

    def at(route):
        expect(page).to_have_url(url + '#' + route)

    def click(selector):
        loc(selector).first.click()

    def save():
        with page.expect_response(lambda r: r.request.method == 'POST') as response:
            click('#quickEdit .primary')
        assert response.value.ok
        expect(pop).to_have_count(0)

    page.goto(url + '#app/overview')
    expect(loc('#chart .marker')).to_have_count(0)
    depth = page.evaluate('history.length')
    click('#addScope')
    at('app/overview')
    expect(name).to_be_focused()
    expect(loc('#pageSheet')).to_be_hidden()
    expect(pop).to_have_attribute('role', 'dialog')
    name.fill('Design review')
    pop.get_by_role('radio', name='Green').check()
    expect(pop.locator('.previewPoint')).to_have_attribute('fill', page.evaluate('Hill.palette[3]'))
    slider = pop.get_by_role('slider')
    point = pop.locator('.previewPoint').bounding_box()
    track = slider.bounding_box()
    page.mouse.move(point['x'] + point['width']/2, point['y'] + point['height']/2)
    page.mouse.down()
    page.mouse.move(track['x'] + track['width']*.8, track['y'] + track['height']*.75, steps=10)
    page.mouse.up()
    expect(pop.locator('.phase')).to_have_text('Downhill')
    slider.press('End')
    expect(pop.locator('.phase')).to_have_text('Downhill')
    slider.press('Home')
    expect(pop.locator('.phase')).to_have_text('Uphill')
    slider.press('ArrowRight')
    page.route('**/state', lambda r: r.fulfill(status=409,json='Please retry'),times=1)
    click('#quickEdit .primary')
    expect(pop.get_by_role('alert')).to_have_text('Please retry')
    expect(name).to_have_value('Design review')
    assert page.evaluate('project.hills.length === 0 && project.history.length === 0')
    save()
    expect(loc('#chart .marker')).to_have_count(1)
    expect(loc('#addScope')).to_be_focused()
    assert page.evaluate('history.length') == depth
    page.reload()
    expect(loc('#chart .marker')).to_have_count(1)
    assert page.evaluate('project.hills[0].pos===1 && project.hills[0].color===3')
    loc('#chart .marker').press('Enter')
    click('#editScope')
    expect(name).to_have_value('Design review')
    name.fill('Design handoff')
    save()
    expect(loc('.formTitle')).to_have_text('Design handoff')
    click('#close')
    at('app/overview')
    assert page.evaluate("project.history[1].hills[0].name") == 'Design review'

    click('#editChart')
    at('app/chart-update')
    editor = loc('#editarea trix-editor')
    editor.click()
    page.keyboard.type('Keep this chart note')
    original = editor.element_handle()
    click('#addScope')
    name.fill('Discard me')
    page.keyboard.press('Escape')
    expect(pop).to_have_count(0)
    expect(loc('#addScope')).to_be_focused()
    expect(editor).to_have_text('Keep this chart note')
    click('#addScope')
    name.fill('Second scope')
    name.press('Enter')
    at('app/chart-update')
    expect(loc('.scopeEditor .scope')).to_have_count(2)
    assert original.evaluate('el => el.isConnected')
    assert page.evaluate('project.hills.length===1 && editHills.length===2')
    loc('.scopeEditor .scope').last.click()
    name.fill('Corrected scope')
    name.press('Control+Enter')
    expect(loc('.scopeEditor')).to_contain_text('Corrected scope')
    expect(editor).to_have_text('Keep this chart note')
    click('#saveChart')
    at('app/overview')
    assert page.evaluate("project.history[0].note==='Keep this chart note' && project.hills.length===2")

    page.set_viewport_size({'width': 360, 'height': 620})
    page.emulate_media(color_scheme='dark', reduced_motion='reduce')
    click('#addScope')
    expect(pop).to_be_visible()
    bounds = pop.bounding_box()
    assert bounds['x']>=0 and bounds['x']+bounds['width']<=360
    assert bounds['y']>=0 and bounds['y']+bounds['height']<=620
    assert page.evaluate('document.getAnimations().length') == 0
    loc('.projecthead').click(position={'x':3,'y':5})
    expect(pop).to_have_count(0)
    page.set_viewport_size({'width':1150,'height':750})

    page.keyboard.press('j')
    expect(loc('#choices .jumpTools')).to_have_count(0)
    for label in ('Overview', 'Board', 'Check-ins', 'Docs'):
        expect(loc('#jump').get_by_text(label,exact=True)).to_have_count(0)
    expect(loc('#choices [aria-selected=true]')).to_contain_text('New card')
    page.keyboard.press('Escape')
    loc('nav [aria-current]').focus()
    page.keyboard.press('ArrowRight')
    expect(loc('nav [data-go="0"]')).to_be_focused()
    page.keyboard.press('Enter')
    at('app/board')
    expect(loc('nav [aria-current]')).to_be_focused()
    click('#launcher')
    expect(loc('#jumpSettings')).to_have_count(0)
    page.fill('.jumpSearch input','Board settings')
    page.keyboard.press('Enter')
    at('app/board')
    expect(loc('input[name=days]')).to_be_focused()
    loc('input[name=days]').fill('15')
    save()
    expect(loc('#settings')).to_contain_text('15 days')
    click('#addColumn')
    expect(name).to_be_focused()
    name.fill('Done')
    click('#quickEdit .primary')
    expect(pop.get_by_role('alert')).to_contain_text('unique')
    name.fill('Review')
    save()
    expect(loc('.board')).to_contain_text('REVIEW')
    expect(loc('#pageSheet')).to_be_hidden()
    click('.editLane')
    name.fill('Reviewing')
    save()
    expect(loc('#settings')).to_contain_text('15 days')
    at('app/board')
    expect(loc('.board')).to_contain_text('REVIEWING')
    assert page.evaluate('project.archiveDays===15')
    click('#create')
    loc('[name=quickTitle]').fill('Still writing')
    click('#addColumn')
    name.fill('Testing')
    save()
    expect(loc('[name=quickTitle]')).to_have_value('Still writing')
    click('#dismiss')
    click('.editLane')
    page.once('dialog', lambda d:d.accept())
    click('#removeItem')
    expect(loc('.board')).not_to_contain_text('REVIEWING')
    page.keyboard.press('j')
    page.fill('.jumpSearch input','Add scope')
    page.keyboard.press('Enter')
    at('app/overview')
    expect(name).to_be_focused()
    click('#cancelEdit')
    expect(loc('#quickEdit,#jump:not([hidden]),#popup:not([hidden])')).to_have_count(0)
    click('#status')
    expect(loc('#popup [role=menuitemradio]').first).to_be_focused()
    page.keyboard.press('ArrowDown')
    page.keyboard.press('Enter')
    expect(loc('#status')).to_have_text('At risk')
    click('#status')
    expect(loc('[aria-checked=true]')).to_be_focused()
    page.keyboard.press('Escape')
    expect(loc('#status')).to_be_focused()
    click('#search')
    page.keyboard.press('Escape')
    expect(loc('#search')).to_be_focused()
    page.keyboard.press('j')
    click('#choices button:has-text("New document")')
    at('app/new-document')
    expect(loc('nav [aria-current]')).to_have_text('Docs')
    click('#close')
    at('app/overview')
    # Keep old column bookmarks useful without a separate form page.
    page.goto('about:blank')
    page.goto(url + '#app/column/5')
    expect(name).to_have_value('Testing')
    at('app/board')
    page.keyboard.press('Escape')
    expect(pop).to_have_count(0)
    assert not errors, errors
    page.close()
    print('Scope and column popups, drafts and direct menu navigation passed:', url)


def verify_files(browser, url):
    """Preview a named upload and keep inline images owned by the document."""
    page = browser.new_page(viewport={'width': 1350,'height': 850}, reduced_motion='reduce')
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    loc = page.locator
    page.goto(url+'#site/docs')
    loc('#upload').wait_for()
    png = page.evaluate("""() => {
      const canvas=document.createElement('canvas');
      canvas.width=180; canvas.height=90;
      return canvas.toDataURL('image/png').split(',')[1];
    }""")
    name = 'Design #1 & café.PNG'
    data = b64decode(png)
    loc('#uploads').set_input_files(dict(name=name,mimeType='image/png',buffer=data))
    loc('.imageThumb img').evaluate('img=>img.decode()')
    loc('[data-tab=Files]').click()
    loc('.imageTile').click()
    expect(loc('.dimensions')).to_contain_text('180 × 90')
    assert loc('.nativeImage').evaluate('img=>img.naturalWidth===180')

    def check_actions(mime, name, data):
        link = page.get_by_role('link', name='Open in new tab')
        download = page.get_by_role('link', name='Download')
        for action in (link,download):
            expect(action).to_have_text('')
            expect(action.locator('svg')).to_be_visible()
        with page.expect_popup() as popup:
            link.click()
        tab = popup.value
        tab.wait_for_load_state('load')
        assert tab.evaluate('document.contentType')==mime
        assert unquote(tab.url).endswith('/'+name)
        tab.close()
        with page.expect_download() as result:
            download.click()
        assert result.value.suggested_filename==name
        assert result.value.path().read_bytes()==data

    check_actions('image/png',name,data)
    page.go_back()
    expect(loc('[data-tab=Files]')).to_have_attribute('aria-pressed','true')
    loc('.doc:has-text("Two pages")').click()
    check_actions('application/pdf','Two pages.pdf',two_page_pdf())
    page.go_back()
    loc('#create').click()
    loc('[name=title]').fill('Working sketches')
    editor = loc('trix-editor')
    expect(page.get_by_role('button',name='Insert image')).to_be_visible()
    editor.click()

    def insert(method):
        editor.evaluate("""(el,[method,png])=>{
          const transfer=new DataTransfer();
          const bytes=Uint8Array.from(atob(png),c=>c.charCodeAt(0));
          transfer.items.add(new File([bytes],'Draft #1.png',{type:'image/png'}));
          const {x,y}=el.getBoundingClientRect();
          const opts={bubbles:true,cancelable:true};
          el.dispatchEvent(method==='drop'
            ?new DragEvent('drop',{...opts,clientX:x+10,clientY:y+21,dataTransfer:transfer})
            :new ClipboardEvent('paste',{...opts,clipboardData:transfer}));
        }""",[method,png])

    insert('drop')
    editor.locator('img').evaluate('img=>img.decode()')
    editor.locator('img').click()
    editor.locator('textarea:not(.trix-autoresize-clone)').fill('First <draft>')
    loc('[name=title]').click()
    assert page.evaluate('sheet.dirty')
    page.route('**/document/site/*', lambda r:r.fulfill(status=409,json='Retry save'),times=1)
    loc('#editDoc').click()
    expect(loc('#docStatus')).to_contain_text('Retry save')
    expect(editor.locator('img')).to_be_visible()
    loc('#retryDoc').click()
    expect(loc('#docStatus')).to_have_text('Saved')
    loc('#editDoc').click()
    image = loc('.readDoc img')
    image.evaluate('img=>img.decode()')
    expect(loc('.readDoc figcaption')).to_have_text('First <draft>')
    first = image.get_attribute('src')
    assert page.request.get(url+first[1:]).body()==data
    assert 'blob:' not in page.evaluate('JSON.stringify(db)')
    assert page.evaluate('project.files.length')==2
    loc('#editDoc').click()
    editor.locator('img').evaluate('img=>img.decode()')
    assert not page.evaluate('sheet.dirty')
    editor.focus()
    editor.evaluate('el=>el.editor.setSelectedRange([1,1])')
    page.keyboard.press('Enter')
    page.keyboard.insert_text('Second version')
    insert('paste')
    expect(editor.locator('img')).to_have_count(2)
    loc('#editDoc').click()
    expect(loc('.readDoc img')).to_have_count(2)
    page.reload()
    expect(loc('.readDoc')).to_contain_text('Second version')
    expect(loc('.readDoc figcaption')).to_have_text('First <draft>')
    expect(loc('.readDoc img')).to_have_count(2)
    second=loc('.readDoc img').last.get_attribute('src')
    loc('#editDoc').click()
    for _ in range(2):
        editor.locator('img').first.click()
        editor.locator('[data-trix-action="remove"]').click()
    expect(editor.locator('img')).to_have_count(0)
    loc('#editDoc').click()
    expect(loc('.readDoc')).to_contain_text('Second version')
    for src in (first,second):
        assert page.request.get(url+src[1:]).status==404
    page.reload()
    expect(loc('#undoDoc,#redoDoc')).to_have_count(0)
    loc('#editDoc').click()
    loc('#undoDoc').click()
    expect(editor.locator('img')).to_have_count(2)
    expect(editor.locator('figcaption').first).to_have_text('First <draft>')
    for src in (first,second):
        assert page.request.get(url+src[1:]).body()==data
    loc('#redoDoc').click()
    expect(editor.locator('img')).to_have_count(0)
    assert not errors,errors
    page.close()
    print('Image and PDF previews, downloads, dropping, pasting and removing images passed:', url)


def verify_stack(browser, url):
    page = browser.new_page(viewport={'width': 1650,'height': 830})
    page.set_default_timeout(5000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    loc=page.locator
    page.goto(url+'#site/overview')
    expect(loc('#home')).to_have_text('All projects')
    width=loc('main').bounding_box()['width']
    for tab in (0,2,3,1):
        loc(f'[data-go="{tab}"]').click()
        assert loc('main').bounding_box()['width']==width
    loc('.projecthead h1 button').click()
    expect(loc('[name=name]')).to_be_focused()
    assert page.evaluate('document.activeElement.selectionEnd')==len('My project')
    page.keyboard.press('Escape')
    expect(loc('#addScope')).to_be_visible()
    toggle=loc('#pinToggle')
    expect(toggle).to_have_attribute('aria-expanded','false')
    assert loc('.pinTabs').evaluate('el=>el.inert')
    toggle.hover()
    expect(toggle).to_have_attribute('aria-expanded','true')
    loc('.openPin').first.hover()
    expect(loc('.pinPaper').first).to_have_css('scale','1.075')
    page.mouse.move(550,85)
    expect(toggle).to_have_attribute('aria-expanded','false')
    page.keyboard.press('Tab')
    toggle.focus()
    toggle.press('ArrowUp')
    expect(loc('.openPin').first).to_be_focused()
    page.keyboard.press('ArrowUp')
    expect(loc('.openPin').last).to_be_focused()
    page.keyboard.press('Escape')
    expect(toggle).to_be_focused()
    expect(toggle).to_have_attribute('aria-expanded','false')
    loc('#home').click()
    expect(loc('#global')).to_have_text('My check-ins')
    loc('[data-project="ops"] .projectLink').click()
    for tab in (1,0):
        loc(f'[data-go="{tab}"]').click()
        hint=loc('[data-lane="0"] .laneHint')
        expect(hint).to_be_visible()
        loc('#create').click()
        expect(hint).to_be_hidden()
        page.keyboard.press('Escape')
        expect(hint).to_be_visible()
    loc('#create').click()
    loc('#inlineCard input').fill('First idea')
    loc('#inlineCard input').press('Enter')
    expect(loc('.cardOpen')).to_have_text('First idea')
    expect(hint).to_be_hidden()
    assert not errors,errors
    page.close()
    mobile=browser.new_page(viewport={'width':320,'height':600},has_touch=True,reduced_motion='reduce')
    mobile.goto(url+'#site/overview')
    mobile.locator('#pinToggle').wait_for()
    mobile.evaluate('()=>{db.pins=project.cards.map(c=>c.id);drawPins()}')
    mobile.tap('#pinToggle')
    expect(mobile.locator('#pinToggle')).to_have_attribute('aria-expanded','true')
    assert mobile.evaluate('document.documentElement.scrollWidth<=innerWidth')
    mobile.locator('.openPin').last.tap()
    expect(mobile.locator('#editCard')).to_be_visible()
    mobile.go_back()
    expect(mobile.locator('#pinToggle')).to_have_attribute('aria-expanded','false')
    mobile.close()
    print('Pin stack, project navigation and empty column hints passed:', url)


def verify_checkins_and_board(browser,url):
    page=browser.new_page(viewport={'width':1360,'height':865},reduced_motion='reduce')
    page.set_default_timeout(4500)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    loc=page.locator

    def save(selector):
        with page.expect_response(lambda r:r.url.endswith('/state') and r.request.method=='POST') as response:
            loc(selector).click()
        assert response.value.ok

    page.goto(url+'#site/overview')
    loc('#launcher').wait_for()
    assert page.evaluate("""() => commit(()=>{
      const s=db.schedules[0]
      Object.assign(s,{cadence:'daily',questions:['Personal question']});
      db.schedules.unshift({...s,id:'spare',title:'Occasional',cadence:'manual'});
      db.checks.push({id:'monday',title:'Occasional',scheduleId:'spare',date:iso(-2),focus:'Personal note'});
      project.schedules[0].questions=['Project question'];
      project.columns=[{id:4,name:'Review',color:'waiting'},{id:5,name:'Testing',color:'doing'}];
      Object.assign(project.cards[1],{active:iso(-12),lane:4});
    })""")
    page.reload()
    loc('[data-go="2"]').click()
    expect(loc('.routineList')).to_contain_text('Project question')
    expect(loc('main')).not_to_contain_text('Personal note')
    expect(loc('header #global')).to_have_count(0)
    page.keyboard.press('j')
    loc('#choices button:has-text("My check-ins")').click()
    expect(loc('.personalJournal')).to_be_visible()
    loc('#home').click()
    expect(loc('.homeActions #global b')).to_have_attribute('data-count','1')
    loc('#day').click()
    expect(loc('.dayHeader #global b')).to_have_attribute('data-count','1')
    page.keyboard.press('Shift+i')
    expect(page).to_have_url(url+'#global-check-ins')
    expect(loc('.routine').first).to_contain_text('Daily check-in')
    expect(loc('.routine').first).to_contain_text('Personal question')
    expect(loc('.entries')).to_contain_text('Personal note')
    expect(loc('.checkFeed')).not_to_contain_text('Project question')
    loc('.routine').first.locator('.answer').click()
    expect(loc('.answerScope')).to_contain_text('My check-ins')
    loc('trix-editor').click()
    page.keyboard.type('Keep this separate')
    save('footer .primary')
    expect(loc('.entry')).to_have_count(2)
    loc('#home').click()
    expect(loc('#global b')).to_have_count(0)
    loc('#global').click()
    loc('#journalFilter').select_option('spare')
    expect(loc('.entry')).to_have_count(1)
    loc('.editCheck').click()
    expect(loc('trix-editor').first).to_contain_text('Personal note')
    loc('#cancel').click()
    expect(loc('#journalFilter')).to_have_value('spare')
    loc('.projectJournals button:has-text("My project")').click()
    expect(page).to_have_url(url+'#site/check-ins')
    expect(loc('main')).not_to_contain_text('Keep this separate')
    loc('[data-go="0"]').click()
    loc('#create').click()
    loc('[name=quickTitle]').fill('Draft')
    count=page.evaluate('history.length')
    loc('#settings').click()
    loc('[data-days="7"]').click()
    expect(loc('#affected')).to_contain_text('1 card will move')
    loc('#cancelEdit').click()
    assert page.evaluate('project.archiveDays===30 && findCard(24).c.lane===4')
    loc('#settings').click()
    loc('[data-days="0"]').click()
    save('#quickEdit .primary')
    expect(loc('#settings')).to_contain_text('Off')
    expect(loc('[name=quickTitle]')).to_have_value('Draft')
    grip=loc('[data-lane="4"] .columnGrip')
    with page.expect_response(lambda r:r.request.method=='POST'):
        grip.press('ArrowRight')
    expect(loc('.editLane').first).to_contain_text('TESTING')
    expect(loc('[name=quickTitle]')).to_have_value('Draft')
    with page.expect_response(lambda r:r.request.method=='POST') as response:
        grip.drag_to(loc('[data-lane="5"] .columnGrip'))
    assert response.value.ok
    expect(loc('.editLane').first).to_contain_text('REVIEW')
    expect(loc('#quickEdit')).to_have_count(0)
    loc('#dismiss').click()
    loc('[data-lane="4"] .fold').click()
    loc('[data-lane="4"] .editLane').click()
    loc('[name=position]').select_option('1')
    loc('[name=color][aria-label=Blue]').check()
    save('#quickEdit .primary')
    assert page.evaluate('history.length')==count
    page.reload()
    expect(loc('[data-lane="4"].folded.todo')).to_have_count(1)
    assert page.evaluate('project.columns[1].id===4 && findCard(24).c.lane===4')
    page.goto('about:blank')
    page.goto(url+'#site/settings')
    expect(page).to_have_url(url+'#site/board')
    expect(loc('#quickEdit [name=days]')).to_have_value('0')
    loc('[data-days="7"]').click()
    page.route('**/state',lambda r:r.fulfill(status=409,json='Retry settings'),times=1)
    loc('#quickEdit .primary').click()
    expect(loc('.editError')).to_have_text('Retry settings')
    assert page.evaluate('project.archiveDays===0 && findCard(24).c.lane===4')
    save('#quickEdit .primary')
    assert page.evaluate('project.archiveDays===7 && findCard(24).c.lane===-1')
    for width in (320,390,490,630,750,910):
        page.set_viewport_size(dict(width=width,height=660))
        for button in ['#home','#global','.projectJournals button','[data-go="0"]']:
            if button=='#global':
                expect(loc('#global span')).to_be_visible()
            if button=='.projectJournals button' and width<=800:
                loc('.projectPicker select').select_option('0')
            else:
                loc(button).first.click()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width,button)
    assert not errors,errors
    page.close()
    print('Personal and project journals, in-place archiving and column moves passed:',url)


def verify_autosave(browser,url):
    """Continue typing during a save, then leave while more edits are pending."""
    page=browser.new_page(viewport={'width':1150,'height':770},reduced_motion='reduce')
    page.set_default_timeout(5000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('dialog',lambda d:(errors.append(d.message),d.dismiss()))
    loc=page.locator
    page.goto(url+'#site/docs')
    loc('#create').click()
    loc('#close').click()
    expect(loc('.documents')).to_be_visible()
    assert page.evaluate('project.docs.length')==1
    loc('#create').click()
    title=loc('input[name=title]')
    content=loc('trix-editor')
    # Hold the first autosave after the request starts.
    page.evaluate("""() => {
        const send=window.fetch;
        window.fetch=(url,options)=>{
            if(url.startsWith('/document/') && !window.releaseSave)
                return new Promise(resolve=>window.releaseSave=()=>resolve(send(url,options)));
            return send(url,options);
        };
    }""")
    title.fill('First title')
    expect(loc('#docStatus')).to_have_text('Saving…')
    page.wait_for_timeout(1050)
    assert page.evaluate('busy && !!window.releaseSave')
    title.fill('Final title')
    content.click()
    page.keyboard.type('Typed during the write')
    page.keyboard.press('Control+z')
    expect(content).not_to_contain_text('Typed during the write')
    page.keyboard.press('Control+Shift+z')
    expect(content).to_contain_text('Typed during the write')
    loc('#editDoc').click()
    page.evaluate('window.releaseSave()')
    expect(loc('.readDoc')).to_contain_text('Typed during the write')
    expect(loc('.formTitle')).to_have_text('Final title')
    assert page.evaluate('project.docs.length')==2
    page.reload()
    loc('#editDoc').wait_for()
    expect(loc('#undoDoc,#redoDoc,.docDock')).to_have_count(0)
    version=page.evaluate('rev')
    for key in ('Control+z','Control+Shift+z','Meta+z','Control+y'):
        page.keyboard.press(key)
    assert page.evaluate('v=>rev===v && !busy',version)
    expect(loc('.formTitle')).to_have_text('Final title')
    loc('#editDoc').click()
    page.keyboard.press('Control+z')
    expect(title).to_have_value('First title')
    page.keyboard.press('Control+Shift+z')
    expect(title).to_have_value('Final title')
    expect(content).to_contain_text('Typed during the write')
    title.fill('Leaving by project tab')
    loc('[data-go="1"]').click()
    expect(loc('#addScope')).to_be_visible()
    page.reload()
    loc('[data-go="3"]').click()
    expect(loc('.doc:has-text("Leaving by project tab")')).to_have_count(1)
    loc('#create').click()
    content.click()
    page.keyboard.insert_text('No title needed')
    page.go_back()
    expect(loc('.doc:has-text("Untitled document")')).to_have_count(1)
    page.go_forward()
    expect(content).to_have_text('No title needed')
    assert not errors,errors
    page.close()
    print('Document autosave, simultaneous typing, navigation and undo keys passed:',url)


def verify_document_controls(browser,url):
    page=browser.new_page(viewport={'width':1200,'height':900},reduced_motion='reduce')
    page.set_default_timeout(4500)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    loc=page.locator
    page.goto(url+'#site/new-document')
    title=loc('input[name=title]')
    title.fill('Planning notes')
    editor=loc('trix-editor')
    def tool(name):
        return page.get_by_role('button',name=name,exact=True)

    editor.focus()
    tool('Heading').click()
    page.keyboard.insert_text('Next steps')
    expect(editor.locator('h1')).to_have_text('Next steps')
    page.keyboard.press('Enter')
    tool('Strikethrough').click()
    page.keyboard.type('Earlier idea')
    expect(editor.locator('del')).to_have_text('Earlier idea')
    tool('Strikethrough').click()
    page.keyboard.press('Enter')
    tool('Bulleted list').click()
    page.keyboard.type('Review')
    page.keyboard.press('Enter')
    page.keyboard.type('With design')
    tool('Increase indent').click()
    expect(editor.locator('ul ul li')).to_have_text('With design')
    tool('Decrease indent').click()
    expect(editor.locator('ul ul')).to_have_count(0)
    tool('Increase indent').click()
    loc('#editDoc').click()
    expect(loc('.readDoc h1')).to_have_text('Next steps')
    expect(loc('.readDoc del')).to_have_text('Earlier idea')
    expect(loc('.readDoc ul ul li')).to_have_text('With design')
    expect(loc('.docSteps,#docTools')).to_have_count(0)

    loc('#close').click()
    loc('#create').click()
    title.fill('Draft artwork')
    editor.focus()
    with page.expect_file_chooser() as picker:
        tool('Insert image').click()
    assert '.png' in picker.value.element.get_attribute('accept')
    png=page.evaluate("""() => {
      const canvas=document.createElement('canvas');
      canvas.width=1000; canvas.height=310;
      return canvas.toDataURL('image/png').split(',')[1];
    }""")
    name='An unusually long image name '*5+'.png'
    picker.value.set_files(dict(name=name,mimeType='image/png',buffer=b64decode(png)))
    picture=editor.locator('img')
    picture.evaluate('img=>img.decode()')
    picture.click()
    expect(editor.locator('.attachment__metadata-container')).to_have_count(0)
    caption=page.get_by_role('textbox',name='Image caption')
    text='A caption still being typed <with punctuation> that needs to wrap on a narrow screen.'
    caption.fill(text)
    expect(loc('#docStatus')).to_have_text('Saved')
    expect(caption).to_be_focused()
    assert text.replace('<','&lt;').replace('>','&gt;') in page.request.get(url+'state').json()['data']['projects'][0]['docs'][0]['rich']['body']
    page.emulate_media(color_scheme='dark')
    page.set_viewport_size(dict(width=320,height=720))
    page.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
    assert caption.evaluate('el=>el.scrollHeight<=el.clientHeight+1')
    box=picture.bounding_box()
    for control in [caption,tool('Remove image')]:
        bounds=control.bounding_box()
        assert bounds['y']>=box['y']+box['height'] and bounds['x']+bounds['width']<=320
    loc('#editDoc').click()
    expect(loc('.readDoc figcaption')).to_have_text(text)
    expect(loc('.attachment__toolbar,#undoDoc,#redoDoc')).to_have_count(0)
    assert not errors,errors
    page.close()
    print('Heading, strikethrough, lists, file picker and focused image caption passed:',url)


def verify_document_bar(browser,url):
    page=browser.new_page(viewport={'width':1240,'height':810})
    page.set_default_timeout(4200)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    loc=page.locator
    page.goto(url+'#site/document/brief')
    toggle=loc('[role=switch][aria-label="Edit document"]')
    expect(toggle).to_have_attribute('aria-checked','false')
    toggle.click()
    expect(toggle).to_have_attribute('aria-checked','true')
    expect(loc('.docFormats .trix-button--icon')).to_have_count(12)
    for name in ('Heading','Strikethrough','Decrease indent','Increase indent','Insert image'):
        expect(page.get_by_role('button',name=name,exact=True)).to_be_visible()
    loc('input[name=title]').fill('New headline')
    editor=loc('trix-editor')
    original=editor.element_handle()
    editor.focus()
    editor.evaluate('el=>el.editor.setSelectedRange([0,0])')
    loc('.docFormats [data-trix-attribute=bold]').click()
    page.keyboard.type('A revision ')
    expect(editor.locator('strong')).to_contain_text('A revision')
    expect(loc('#saveDocument,#cancel')).to_have_count(0)
    expect(loc('#docStatus')).to_have_text('Saved')
    assert original.evaluate('el=>el.isConnected')
    assert not page.evaluate('sheet.dirty')
    toggle.click()
    expect(loc('.formTitle')).to_have_text('New headline')
    expect(loc('.readDoc strong')).to_contain_text('A revision')
    expect(editor).to_have_count(0)
    page.reload()
    expect(loc('#undoDoc,#redoDoc')).to_have_count(0)
    toggle.click()
    loc('#undoDoc').click()
    expect(loc('input[name=title]')).to_have_value('Website redesign brief')
    page.reload()
    loc('#redoDoc').click()
    expect(loc('input[name=title]')).to_have_value('New headline')
    expect(editor.locator('strong')).to_contain_text('A revision')
    for width in (320,400,530,600,700):
        page.set_viewport_size(dict(width=width,height=735))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        expect(toggle).to_be_in_viewport()
        assert loc('.docDock button.trix-button--icon,.docSteps button').evaluate_all('''buttons=>{
          const rects=buttons.map(b=>b.getBoundingClientRect());
          return rects.length===14 && rects.every((r,i)=>r.width>0&&r.left>=0&&r.right<=innerWidth&&
            rects.slice(i+1).every(b=>b.left>=r.right||b.right<=r.left||b.top>=r.bottom||b.bottom<=r.top))
        }'''),width
    page.set_viewport_size(dict(width=320,height=700))
    page.emulate_media(color_scheme='dark')
    editor.focus()
    editor.evaluate('el=>el.editor.setSelectedRange([0,10])')
    loc('#docTools [data-trix-action=link]').click()
    link=loc('#docTools [data-trix-input]')
    expect(link).to_be_focused()
    assert link.bounding_box()['width']>180
    link.fill('https://example.org/plan')
    link.press('Enter')
    toggle.click()
    expect(loc('.readDoc a')).to_have_attribute('href','https://example.org/plan')
    expect(page).to_have_url(url+'#site/document/brief')
    expect(loc('.formTitle')).to_have_text('New headline')
    page.reload()
    expect(loc('.readDoc a[href="https://example.org/plan"] strong')).to_have_text('A revision')
    assert not errors,errors
    page.close()
    print('Document switch, formatting, autosave and persistent undo passed:',url)


def verify_workflows(browser, url):
    """Find a specific message, capture a list, then work across projects."""
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    page.set_default_timeout(4500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    loc = page.locator
    press = page.keyboard.press

    def click(selector):
        loc(selector).first.click()

    def save(selector):
        with page.expect_response(lambda r:r.request.method=='POST') as response:
            click(selector)
        assert response.value.ok

    page.goto(url+'#site/overview')
    expect(loc('#addScope')).to_be_visible()
    assert page.evaluate("""() => commit(()=>{
      db.mail[0].title=db.mail[1].title='Updated quote';
      db.mail[0].sender='Morgan <morgan@example.org>';
      db.mail[1].sender='Sofia <sofia@example.org>';
      project.columns.push({id:4,name:'Proofing',color:'doing'});
      Object.assign(project.cards[1],{due:iso(-2),lane:4,golden:true});
      project.cards[2].due=iso(2);
      project.schedules[0].cadence='daily';
      db.schedules[0].cadence='manual';
    })""")
    page.reload()
    click('#search')
    expect(loc('#here')).to_have_attribute('aria-pressed','true')
    search=loc('.jumpSearch input')
    results=loc('#choices [role=option]')
    search.fill('Updated quote')
    expect(results).to_have_count(1)
    expect(results).to_contain_text('Sofia')
    click('#launcher')
    expect(results).to_have_count(2)
    click('#search')
    expect(results).to_have_count(1)
    click('#everywhere')
    expect(search).to_have_value('Updated quote')
    expect(results).to_have_count(2)
    expect(loc('#choices')).to_contain_text('Morgan')
    search.fill('morgan@example.org')
    press('Enter')
    expect(page).to_have_url(url+'#app/email/unlinked')
    page.go_back()
    expect(page).to_have_url(url+'#site/overview')

    press('j')
    expect(loc('#choices .groupLabel').first).to_have_text('In My project')
    first_project=loc('#choices button:has-text("Operations")')
    expect(first_project).to_be_in_viewport()
    for tab in ('Overview','Board','Check-ins','Docs'):
        search.fill(tab)
        expect(loc('#choices').get_by_text(tab,exact=True)).to_have_count(0)
    search.fill('#20')
    press('Enter')
    expect(page).to_have_url(url+'#site/card/20')
    click('#editCard')
    click('#step')
    paste='• Send launch notes\r\n- [x] Confirm newsletter copy\n\n1. Review <pricing>\n☐ Call Sofia'
    loc('#steps input[type=text]').last.evaluate("""(input,text)=>{
        const clipboardData=new DataTransfer();
        clipboardData.setData('text/plain',text);
        input.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData}));
    }""",paste)
    expect(loc('#steps .step')).to_have_count(9)
    expect(loc('#steps input[type=checkbox]').nth(6)).to_be_checked()
    expect(loc('#steps input[type=text]').last).to_be_focused()
    save('#pageSheet footer .primary')
    expect(page).to_have_url(url+'#site/card/20')
    page.reload()
    expect(loc('#taskRows .step').nth(7)).to_have_text('Review <pricing>')
    expect(loc('#taskRows input').nth(6)).to_be_checked()
    click('#home')
    press('j')
    search.fill('newsletter copy')
    expect(results).to_have_count(1)
    expect(results).to_contain_text('Confirm newsletter copy')
    press('Enter')
    expect(page).to_have_url(url+'#site/card/20')
    page.go_back()
    click('#day')
    expect(loc('.dayGroup h2').first).to_contain_text('Overdue')
    expect(loc('.dayGroup h2').nth(1)).to_contain_text('Today')
    expect(loc('.dayGroup h2').nth(2)).to_contain_text('Coming up')
    expect(loc('.dayCheck')).to_have_count(1)
    expect(loc('[data-card="24"]')).to_have_count(1)
    expect(loc('[data-card="24"]')).to_contain_text('Proofing')
    field=loc('.dayHeader input')
    field.fill('review layout')
    expect(loc('.daily')).to_have_count(1)
    before=page.evaluate('findCard(24).c')
    page.route('**/state', lambda r:r.fulfill(status=409,json='Retry this change'),times=1)
    click('.dayFinish')
    expect(loc('#toast')).to_have_text('Retry this change')
    assert page.evaluate('findCard(24).c')==before
    save('.dayFinish')
    expect(loc('.dayDone')).to_contain_text('1 done today')
    expect(field).to_have_value('review layout')
    save('#toast button')
    expect(loc('.dayFinish')).to_be_visible()
    assert page.evaluate('findCard(24).c')==before
    loc('.daily').press('d')
    expect(loc('.dayDone')).to_be_visible()
    click('.dayDone summary')
    click('.dayDone .daily')
    expect(page).to_have_url(url+'#site/card/24')
    click('#close')
    expect(field).to_have_value('review layout')
    expect(loc('.dayDone .daily')).to_be_visible()
    page.reload()
    expect(loc('.dayDone .daily')).to_be_visible()
    field.fill('')
    page.set_viewport_size({'width':320,'height':650})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors,errors
    page.close()
    print('Project search, list paste, daily actions and undo passed:',url)


def verify_home(browser, url):
    """Home organization, shortcut discovery and returning to a previous layout."""
    page = browser.new_page(viewport={'width': 1380, 'height': 850}, color_scheme='light')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(5000)
    loc = page.locator

    def click(selector):
        loc(selector).first.click()

    def save(selector='footer .primary'):
        with page.expect_response(lambda r: r.url.endswith('/state') and r.request.method=='POST') as response:
            click(selector)
        assert response.value.ok

    page.goto(url)
    expect(loc('.projectTile')).to_have_count(3)
    expect(loc('.scene,#newFolder,.folderTile,.emptyTile')).to_have_count(0)
    # A legacy folder is ignored. Every tile remains visible.
    page.evaluate('''() => {
        db.folders=[{id:'prior',name:'Client projects'}];
        db.projects[2].folder='prior';
        render();
    }''')
    expect(loc('.projectTile')).to_have_count(3)
    save('[data-project="ops"] .star')
    page.reload()
    expect(loc('.projectLink').first).to_contain_text('Operations')
    expect(loc('.star').first).to_have_attribute('aria-pressed', 'true')
    save('[data-project="ops"] .star')
    # Press and release on blank space well below the title.
    tile=loc('[data-project="site"]')
    box=tile.bounding_box()
    tile.click(position={'x': box['width']/2, 'y':box['height']*.68}, delay=100)
    expect(page).to_have_url(url + '#site/overview')
    expect(loc('#status')).to_have_text('Set status')
    edges = set()
    for status in ('On track','At risk','Off track','On hold','Complete'):
        click('#status')
        save('#popup button:has-text("'+status+'")')
        expect(loc('#status')).to_have_text(status)
        expect(loc('#status .status svg')).to_be_visible()
        click('#home')
        if status == 'Complete':
            expect(tile).to_have_count(0)
            expect(loc('#pins')).to_be_hidden()
            expect(loc('.week')).not_to_contain_text('Design homepage hero')
            expect(loc('.activity')).not_to_contain_text('My project')
            assert loc('[data-project="ops"]').evaluate("el=>getComputedStyle(el,'::before').content") == 'none'
            click('#completedProjects')
            expect(page).to_have_url(url + '#completed-projects')
        expect(tile).to_have_attribute('data-status', status)
        expect(tile.locator('.status')).to_have_count(0)
        link = tile.locator('.projectLink')
        expect(link).to_have_attribute('aria-description', status)
        expect(link.locator('svg, img')).to_have_count(0)
        expect(tile).to_have_css('background-image', 'none')
        color, shadow, animation = tile.evaluate("""el => {
            const edge = getComputedStyle(el, '::before');
            return [edge.backgroundColor, edge.boxShadow, edge.animationName];
        }""")
        assert shadow != 'none'
        assert animation == ('none' if status == 'On hold' else 'lightEdge')
        edges.add(color)
        page.evaluate("Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})))")
        if status != 'Complete':
            # The backing extends below the face of the card.
            box = tile.bounding_box()
            page.mouse.click(box['x'] + 50, box['y'] + box['height'] + 4)
            expect(page).to_have_url(url + '#site/overview')
    assert len(edges) == 5
    link.hover()
    expect(loc('#tip')).to_be_visible()
    expect(loc('#tip')).to_have_text('Complete')
    link.click()
    click('#status')
    save('#popup button:has-text("On track")')
    click('#home')
    expect(loc('#completedProjects')).to_have_count(0)
    expect(loc('.openPin')).to_have_count(2)
    expect(tile).to_be_visible()
    page.keyboard.press('n')
    expect(loc('select[name=folder]')).to_have_count(0)
    page.fill('input[name=name]', 'Spring')
    page.fill('input[name=description]', 'First steps')
    save()
    expect(loc('h1')).to_have_text('Spring')
    page.go_back()
    expect(page).to_have_url(url + '#projects')
    expect(loc('.statusChanged')).to_have_count(0)
    expect(loc('.description')).to_have_text('First steps')
    click('[data-project="ops"] .tileDocs')
    expect(loc('#chooseFiles')).to_be_visible()
    page.set_input_files('#uploads',dict(name='paper.txt',mimeType='text/plain',buffer=b'Notes'))
    expect(loc('.doc')).to_have_count(1)
    expect(loc('#chooseFiles')).to_have_count(0)
    expect(loc('#upload')).to_be_visible()
    click('#home')
    click('[data-project="app"] .tileDocs')
    expect(loc('.doc')).to_have_count(1)
    expect(loc('#chooseFiles')).to_have_count(0)
    click('#home')
    click('#expandGrid')
    expect(loc('.week')).to_be_hidden()
    click('.tileDocs')
    expect(loc('#chooseFiles')).to_have_count(0)
    create = page.get_by_role('button', name='New document', exact=True)
    expect(create).to_have_text('')
    page.evaluate("Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})))")
    create.hover()
    expect(loc('#tip')).to_contain_text('New document')
    expect(loc('#tip')).to_be_visible()
    page.keyboard.down('Shift')
    expect(loc('body')).to_have_class('showKeys')
    page.keyboard.up('Shift')
    page.keyboard.press('n')
    expect(page).to_have_url(url + '#site/new-document')
    page.fill('input[name=title]', 'A home page note')
    click('trix-editor')
    page.keyboard.type('Next steps')
    click('#close')
    expect(page).to_have_url(url + '#site/docs')
    page.go_back()
    expect(loc('.week')).to_be_hidden()
    page.keyboard.press('Escape')
    expect(loc('.week')).to_be_visible()
    expect(loc('.event').first).to_contain_text('A home page note')
    click('#expandActivity')
    click('.event:has-text("Website redesign brief")')
    expect(page).to_have_url(url + '#site/document/brief')
    page.go_back()
    expect(loc('#expandActivity')).to_have_attribute('aria-expanded', 'true')
    page.keyboard.press('j')
    expect(loc('#choices')).not_to_contain_text('New folder')
    page.keyboard.press('Escape')
    click('.projectLink:has-text("Spring")')
    click('#editProject')
    page.fill('input[name=description]', 'Updated description')
    save()
    expect(page).to_have_url(url + '#'+page.evaluate('project.id')+'/overview')
    page.keyboard.press('Shift+h')
    expect(loc('.description')).to_have_text('Updated description')
    page.evaluate("""() => {
        const p = db.projects.find(project => project.id === 'site');
        p.name = 'A very long project name '.repeat(5);
        p.description = 'A description that wraps to another line. '.repeat(3);
        render();
    }""")
    for width in (320, 390, 861, 1101, 1500):
        page.set_viewport_size({'width':width, 'height':810})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert tile.evaluate("""el => {
            const text = el.querySelector('.description').getBoundingClientRect();
            const links = el.querySelector('.projectLinks').getBoundingClientRect();
            return text.bottom <= links.top && links.bottom <= el.getBoundingClientRect().bottom;
        }"""), width
    assert not errors, errors
    page.close()
    print('Home, status labels and glowing edges, stars, uploads, quick actions and activity links passed:', url)


def verify_personal(browser, url):
    """Check editing, navigation and persistence against a fresh database."""
    page = browser.new_page(viewport={'width': 1360, 'height': 850}, color_scheme='light')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(6000)
    loc = page.locator

    def click(selector):
        loc(selector).first.click()

    def at(route):
        expect(page).to_have_url(url + '#' + route)

    def saved_click(selector):
        with page.expect_response(lambda r: r.url.endswith('/state') and r.request.method=='POST') as response:
            click(selector)
        assert response.value.ok

    def mention(prefix):
        page.keyboard.type(prefix)
        expect(loc('#references')).to_be_visible()
        page.keyboard.press('Enter')
        expect(loc('#references')).to_be_hidden()

    page.goto(url)
    expect(loc('.week')).to_be_in_viewport()
    assert loc('.week').bounding_box()['y'] < loc('.projectTile').first.bounding_box()['y']
    saved_click('#theme')
    page.reload()
    expect(loc('html')).to_have_attribute('data-theme','dark')
    click('.tileBoard')
    saved_click('.card[data-id="24"] .goldBtn')
    expect(loc('.card').first).to_have_attribute('data-id','24')
    expect(loc('.card').first).to_have_class('card golden')
    page.reload()
    expect(loc('.card').first).to_have_attribute('data-id','24')
    click('.cardOpen')
    saved_click('.goldBtn')
    expect(loc('.goldBtn')).to_have_attribute('aria-pressed','false')
    page.go_back()
    expect(loc('.card').first).to_have_attribute('data-id','20')
    click('.cardOpen')
    click('#editCard')
    click('#step')
    page.keyboard.type('First new task')
    page.keyboard.press('Enter')
    at('site/edit-card/20')
    page.keyboard.type('Second new task')
    page.keyboard.press('Alt+ArrowUp')
    expect(loc('.step input[type=text]').nth(5)).to_have_value('Second new task')
    handles = loc('#steps .grip')
    handles.nth(6).drag_to(handles.first)
    expect(loc('.step input[type=text]').first).to_have_value('First new task')
    saved_click('footer .primary')
    at('site/card/20')
    expect(loc('#taskRows .step').first).to_contain_text('First new task')
    expect(loc('#taskRows input').nth(1)).to_be_checked()
    loc('#taskRows .grip').nth(1).press('ArrowUp')
    expect(loc('#taskRows input').first).to_be_checked()
    page.reload()
    expect(loc('#taskRows input').first).to_be_checked()
    expect(loc('#taskRows .step').nth(1)).to_contain_text('First new task')

    click('[data-go="2"]')
    click('.configure')
    loc('select[name=cadence]').select_option('weekly')
    loc('select[name=weekday]').select_option('5')
    loc('#questions input').first.fill('What did we learn?')
    saved_click('footer .primary')
    expect(loc('.routineList')).to_contain_text('Every Friday')
    expect(loc('.entry')).to_contain_text('What’s your focus today?')
    click('#home')
    click('#global')
    at('global-check-ins')
    click('#newSchedule')
    page.fill('input[name=title]', 'Workspace notes')
    loc('select[name=cadence]').select_option('daily')
    page.fill('#questions input','Which projects matter today?')
    saved_click('footer .primary')
    click('.routine:has-text("Workspace notes") .answer')
    click('trix-editor')
    page.keyboard.type('Review ')
    mention('@Website')
    page.keyboard.type('and ')
    mention('@Two')
    page.keyboard.type('and ')
    mention('@Feedback')
    page.keyboard.type('then ')
    mention('#20')
    saved_click('footer .primary')
    at('global-check-ins')
    page.reload()
    expect(loc('.entry a[href="#site/document/brief"]')).to_have_text('@Website redesign brief')
    expect(loc('.entry a[href="#site/file/test-pdf"]')).to_have_text('@Two pages.pdf')
    expect(loc('.entry a[href="#site/email/sam"]')).to_have_text('@Feedback on wireframes')
    expect(loc('.entry a[href="#site/card/20"]')).to_contain_text('Design homepage hero')
    click('.editCheck')
    expect(loc('trix-editor a')).to_have_count(4)
    saved_click('footer .primary')
    click('.entry a[href="#site/card/20"]')
    at('site/card/20')
    page.go_back()
    at('global-check-ins')
    click('.entry a[href="#site/document/brief"]')
    at('site/document/brief')
    page.go_back()
    at('global-check-ins')
    click('.entry a[href="#site/file/test-pdf"]')
    at('site/file/test-pdf')
    expect(loc('iframe.nativePDF')).to_be_visible()
    page.go_back()
    at('global-check-ins')
    click('.entry a[href="#site/email/sam"]')
    at('site/email/sam')
    page.go_back()
    at('global-check-ins')
    click('#home')
    click('.projectLink')
    click('[data-go="2"]')
    expect(loc('.routineList')).to_contain_text('Every Friday')
    expect(loc('.entry')).to_have_count(1)
    assert page.evaluate("""() => {
      const current=(cadence,day,checks=[])=>Checkins.state({checks},
        {id:'x',cadence,monthDay:31,weekday:1},day);
      return current('monthly','2028-02-29').due==='2028-02-29'
        && current('monthly','2027-02-28').next==='2027-03-31'
        && current('weekly','2026-12-13').due==='2026-12-07'
        && current('weekdays','2026-12-11').next==='2026-12-14'
        && !current('daily','2026-12-13',[{scheduleId:'x',date:'2026-12-13'}]).due
        && !current('paused','2026-12-13').due;
    }""")
    saved_click('#theme')
    expect(loc('html')).to_have_attribute('data-theme','light')
    page.set_viewport_size({'width':390,'height':844})
    click('#home')
    expect(loc('.week')).to_be_in_viewport()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors, errors
    page.close()
    print('Golden cards, checklist ordering, references, schedules and themes passed:', url)


def verify_project_lifecycle(browser, url):
    page = browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    loc = page.locator

    def click(selector):
        loc(selector).first.click()

    def save(selector):
        with page.expect_response(lambda r: r.request.method == 'POST') as response:
            click(selector)
        assert response.value.ok

    def edit():
        click('#editProject')

    def delete():
        page.once('dialog', lambda d: d.accept())
        save('#delete')
        expect(page).to_have_url(url+'#projects')

    page.goto(url)
    save('[data-project="site"] .star')
    click('[data-project="site"] .projectLink')
    click('[data-go="2"]')
    click('.configure')
    loc('[name=cadence]').select_option('daily')
    save('footer .primary')
    click('#status')
    save('#popup button:has-text("Complete")')
    click('#home')
    page.reload()
    expect(loc('#completedProjects')).to_contain_text('(1)')
    expect(loc('main')).not_to_contain_text('My project')
    expect(loc('.openPin')).to_have_count(0)
    click('#day')
    expect(loc('main')).not_to_contain_text('Project check-in')
    expect(loc('main')).not_to_contain_text('Design homepage hero')
    page.keyboard.press('j')
    expect(loc('#choices')).not_to_contain_text('My project')
    page.fill('.jumpSearch input', 'homepage hero')
    expect(loc('#choices')).to_contain_text('No matches')
    page.fill('.jumpSearch input', 'Completed projects')
    page.keyboard.press('Enter')
    expect(page).to_have_url(url+'#completed-projects')
    page.reload()
    expect(loc('.projectTile')).to_have_count(1)
    expect(loc('.star')).to_have_attribute('aria-pressed','true')
    click('.projectLink')
    click('#status')
    save('#popup button:has-text("At risk")')
    click('#home')
    expect(loc('.star').first).to_have_attribute('aria-pressed','true')
    expect(loc('.openPin')).to_have_count(2)
    expect(loc('.week')).to_contain_text('Project check-in')

    click('.projectLink')
    edit()
    prompts = []
    page.once('dialog', lambda d: (prompts.append(d.message), d.dismiss()))
    click('#delete')
    assert 'My project' in prompts[0]
    expect(loc('#pageSheet')).to_be_visible()
    page.route('**/delete-project/site', lambda r: r.fulfill(status=409,json='Reload to retry'), times=1)
    page.once('dialog', lambda d: d.accept())
    click('#delete')
    expect(loc('#toast')).to_have_text('Reload to retry')
    expect(loc('input[name=name]')).to_have_value('My project')
    delete()
    expect(loc('.projectTile')).to_have_count(2)
    page.go_back()
    expect(page).to_have_url(url+'#projects')
    expect(loc('.projecthead')).to_have_count(0)
    page.reload()
    expect(loc('.projectTile')).to_have_count(2)
    for pid in ('app','ops'):
        click(f'[data-project="{pid}"] .projectLink')
        click('#status')
        save('#popup button:has-text("Complete")')
        click('#home')
    expect(loc('.projectTile')).to_have_count(0)
    expect(loc('#completedProjects')).to_contain_text('(2)')
    for pid in ('app','ops'):
        click('#completedProjects')
        click(f'[data-project="{pid}"] .projectLink')
        edit()
        delete()
    page.reload()
    expect(loc('#completedProjects,.projectTile')).to_have_count(0)
    expect(loc('.projects')).to_contain_text('Create a project')
    click('#global')
    click('.answer')
    page.locator('trix-editor').first.click()
    page.keyboard.type('Global notes')
    save('footer .primary')
    expect(loc('.entry')).to_contain_text('Global notes')
    click('#home')
    click('#newproject')
    page.fill('input[name=name]', 'Fresh start')
    save('footer .primary')
    page.reload()
    expect(loc('h1')).to_have_text('Fresh start')
    assert not errors, errors
    page.close()
    print('Project completion, reopening, deletion and empty workspace passed:', url)


def verify_mail_and_office(browser, url):
    """Import HTML emails with tables/attachments, preview Word/Excel files and @-mention them."""
    page = browser.new_page(viewport={'width': 1360, 'height': 860}, reduced_motion='reduce')
    page.set_default_timeout(6000)
    errors, console_errors, external = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
    page.route('https://tracker.invalid/**', lambda r: (external.append(r.request.url), r.abort()))
    loc = page.locator

    page.goto(url + '#site/docs')
    loc('#upload').wait_for()
    loc('#uploads').set_input_files(dict(
        name='budget.eml', mimeType='message/rfc822',
        buffer=sample_eml_with_table_and_attachments(),
    ))
    expect(loc('#toast')).to_contain_text('Email and 3 attachments added')
    expect(loc('.doc:has-text("Budget & Timeline")')).to_have_count(1)
    expect(loc('.doc:has-text("Report.docx")')).to_contain_text('Word')
    expect(loc('.doc:has-text("Budget.xlsx")')).to_contain_text('Excel')
    expect(loc('.doc:has-text("Notes.pdf")')).to_contain_text('PDF')
    expect(loc('.doc:has-text("logo.png")')).to_have_count(0)
    expect(loc('.doc:has-text("smime.p7s")')).to_have_count(0)

    loc('.doc:has-text("Budget & Timeline")').click()
    expect(loc('iframe.mailFrame')).to_be_visible()
    mail_frame = page.frame_locator('iframe.mailFrame')
    expect(mail_frame.locator('table th[colspan="2"]')).to_have_text('Summary')
    expect(mail_frame.locator('table td[rowspan="2"]')).to_have_text('Core')
    expect(mail_frame.locator('table')).to_contain_text('Phase 2')
    expect(mail_frame.locator('img')).to_have_count(1)
    assert mail_frame.locator('img').evaluate('img => img.complete && img.naturalWidth === 1')
    expect(loc('.mailAttachments .mailFile')).to_have_count(3)
    assert not external, external

    # Open Word attachment straight from the email and verify preview + new tab + original download.
    loc('.mailFile:has-text("Report.docx")').click()
    expect(loc('iframe.officePreview')).to_be_visible()
    word_frame = page.frame_locator('iframe.officePreview')
    expect(word_frame.locator('h1')).to_have_text('Quarterly Report')
    expect(word_frame.locator('li')).to_have_text('Bullet item')
    expect(word_frame.locator('table th[colspan="2"]')).to_have_text('Merged Header')
    expect(word_frame.locator('table td[rowspan="2"]')).to_have_text('Tall cell')
    expect(word_frame.locator('img')).to_have_count(1)
    with page.expect_popup() as popup:
        page.get_by_role('link', name='Open in new tab').click()
    tab = popup.value
    tab.wait_for_load_state('load')
    expect(tab.locator('h1')).to_have_text('Quarterly Report')
    tab.close()
    with page.expect_download() as dl:
        page.get_by_role('link', name='Download').click()
    assert dl.value.suggested_filename == 'Report.docx'
    assert dl.value.path().read_bytes() == sample_docx()
    loc('#openMail').click()
    expect(loc('iframe.mailFrame')).to_be_visible()

    # Open Excel attachment and switch sheets via pure-CSS tabs (zero JS).
    loc('.mailFile:has-text("Budget.xlsx")').click()
    expect(loc('iframe.officePreview')).to_be_visible()
    excel_frame = page.frame_locator('iframe.officePreview')
    expect(excel_frame.locator('#p0')).to_be_visible()
    expect(excel_frame.locator('#p0')).to_contain_text('Q4 Budget <draft>')
    expect(excel_frame.locator('#p0')).to_contain_text('2025-12-14')
    expect(excel_frame.locator('#p1')).to_be_hidden()
    excel_frame.locator('.tabs label:has-text("Schedule")').click()
    expect(excel_frame.locator('#p1')).to_be_visible()
    expect(excel_frame.locator('#p1')).to_contain_text('Milestone One')
    expect(excel_frame.locator('#p0')).to_be_hidden()
    with page.expect_download() as dl:
        page.get_by_role('link', name='Download').click()
    assert dl.value.suggested_filename == 'Budget.xlsx'
    assert dl.value.path().read_bytes() == sample_xlsx()

    # Reference the imported attachment from a document via @ and navigate straight to its preview.
    loc('[data-go="3"]').click()
    loc('#create').click()
    loc('input[name=title]').fill('Meeting notes')
    loc('trix-editor').click()
    page.keyboard.type('See ')
    page.keyboard.type('@Budget.xlsx')
    expect(loc('#references')).to_be_visible()
    expect(loc('#references .groupLabel')).to_have_text('Docs & files')
    page.keyboard.press('Enter')
    expect(loc('#references')).to_be_hidden()
    loc('#editDoc').click()
    expect(loc('.readDoc a')).to_have_text('@Budget.xlsx')
    loc('.readDoc a').click()
    expect(loc('iframe.officePreview')).to_be_visible()
    # Verify email and Office previews in dark mode and mobile width with zero console/page errors.
    page.emulate_media(color_scheme='dark')
    page.set_viewport_size({'width': 390, 'height': 844})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not external, external
    assert not console_errors, console_errors
    assert not errors, errors
    page.close()
    print('HTML emails, attachments, Word/Excel previews and @ document references passed:', url)


def verify_clips(browser, url):
    """Add, copy, edit, search and highlight-to-clip snippets from emails, docs and Office previews."""
    page = browser.new_page(viewport={'width': 1360, 'height': 860}, reduced_motion='reduce')
    page.set_default_timeout(6000)
    errors, console_errors = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
    loc = page.locator

    def save_quick():
        with page.expect_response(lambda r: r.url.endswith('/state') and r.request.method == 'POST') as res:
            loc('#quickEdit .primary').click()
        assert res.value.ok
        expect(loc('#quickEdit')).to_have_count(0)

    # 1. Manual clip creation, copy, edit and persistence on project overview.
    page.goto(url + '#site/overview')
    expect(loc('.clipsblock.emptyClips')).to_be_visible()
    loc('#addClip').click()
    expect(loc('#quickEdit input[name=label]')).to_be_focused()
    loc('#quickEdit input[name=label]').fill('Kostenträger')
    loc('#quickEdit textarea[name=text]').fill('KT-4711-0815')
    save_quick()
    expect(loc('.clipCard')).to_have_count(1)
    expect(loc('.clipCard .clipLabel')).to_have_text('Kostenträger')
    expect(loc('.clipCard .clipValue')).to_have_text('KT-4711-0815')
    page.reload()
    expect(loc('.clipCard .clipValue')).to_have_text('KT-4711-0815')

    loc('.clipCard .copyClip').click()
    expect(loc('#toast')).to_contain_text('Copied Kostenträger')

    loc('.clipCard .editClip').click()
    loc('#quickEdit textarea[name=text]').fill('KT-4711-9999')
    save_quick()
    expect(loc('.clipCard .clipValue')).to_have_text('KT-4711-9999')

    # 2. Highlight text inside an imported HTML email table and save as a clip.
    loc('[data-go="3"]').click()
    loc('#uploads').set_input_files(dict(
        name='budget.eml', mimeType='message/rfc822',
        buffer=sample_eml_with_table_and_attachments(),
    ))
    loc('.doc:has-text("Budget & Timeline")').click()
    expect(loc('iframe.mailFrame')).to_be_visible()
    mail_frame = page.frame_locator('iframe.mailFrame')
    expect(mail_frame.locator('table')).to_contain_text('Phase 2')
    page.evaluate('''() => {
      const doc = document.querySelector('iframe.mailFrame').contentDocument;
      const el = [...doc.querySelectorAll('td')].find(td => td.textContent.includes('Phase 2'));
      const range = doc.createRange();
      range.selectNodeContents(el);
      const sel = doc.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      el.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    }''')
    expect(loc('#clipPrompt')).to_be_visible()
    loc('#clipPrompt').click()
    expect(loc('#quickEdit textarea[name=text]')).to_have_value('Phase 2')
    expect(loc('#quickEdit .clipOrigin')).to_contain_text('Budget & Timeline')
    loc('#quickEdit input[name=label]').fill('Current Phase')
    with page.expect_response(lambda r: r.url.endswith('/state') and r.request.method == 'POST') as res:
        loc('#quickEdit input[name=label]').press('Enter')
    assert res.value.ok
    expect(loc('#quickEdit')).to_have_count(0)
    expect(loc('#toast')).to_contain_text('Clip saved')
    expect(loc('iframe.mailFrame')).to_be_visible()

    # 3. Highlight text inside a Word .docx preview and save with Enter (no label).
    loc('.mailFile:has-text("Report.docx")').click()
    expect(loc('iframe.officePreview')).to_be_visible()
    word_frame = page.frame_locator('iframe.officePreview')
    expect(word_frame.locator('h1')).to_have_text('Quarterly Report')
    page.evaluate('''() => {
      const doc = document.querySelector('iframe.officePreview').contentDocument;
      const el = doc.querySelector('h1');
      const range = doc.createRange();
      range.selectNodeContents(el);
      const sel = doc.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      el.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    }''')
    expect(loc('#clipPrompt')).to_be_visible()
    loc('#clipPrompt').click()
    expect(loc('#quickEdit textarea[name=text]')).to_have_value('Quarterly Report')
    with page.expect_response(lambda r: r.url.endswith('/state') and r.request.method == 'POST') as res:
        loc('#quickEdit input[name=label]').press('Enter')
    assert res.value.ok

    # 4. Highlight text inside a written document in read mode.
    loc('[data-go="3"]').click()
    loc('.doc:has-text("Website redesign brief")').click()
    expect(loc('.readDoc h1')).to_be_visible()
    loc('.readDoc h1').evaluate('''el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = document.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      el.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    }''')
    expect(loc('#clipPrompt')).to_be_visible()
    loc('#clipPrompt').click()
    expect(loc('#quickEdit textarea[name=text]')).to_have_value('What needs to change?')
    save_quick()

    # 5. Overview shows all 4 clips, source link opens the original email, search finds clips.
    loc('[data-go="1"]').click()
    expect(loc('.clipCard')).to_have_count(4)
    loc('.clipCard:has-text("Current Phase") .clipSource').click()
    expect(loc('iframe.mailFrame')).to_be_visible()

    page.keyboard.press('j')
    loc('.jumpSearch input').fill('KT-4711-9999')
    expect(loc('#choices [role=option]').first).to_contain_text('Kostenträger')
    page.keyboard.press('Enter')
    expect(page).to_have_url(url + '#site/overview')
    expect(loc('.clipCard:has-text("Kostenträger") .copyClip')).to_be_focused()

    # 6. Deleting a clip does not affect its source email.
    loc('.clipCard:has-text("Current Phase") .editClip').click()
    page.once('dialog', lambda d: d.accept())
    with page.expect_response(lambda r: r.url.endswith('/state') and r.request.method == 'POST') as res:
        loc('#removeItem').click()
    assert res.value.ok
    expect(loc('.clipCard')).to_have_count(3)
    assert page.evaluate('db.mail.some(m => m.title === "Budget & Timeline")')

    # Dark mode & mobile check.
    page.emulate_media(color_scheme='dark')
    page.set_viewport_size({'width': 390, 'height': 844})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not console_errors, console_errors
    assert not errors, errors
    page.close()
    print('Project clips, highlight-to-clip, copy, source links and search passed:', url)


def run_checks(browser, *checks):
    with tempfile.TemporaryDirectory() as work:
        database = Path(work) / 'test.sqlite3'
        seed(load_app(), database)
        app = subprocess.Popen([sys.executable, str(ARCHIVE), '--db', str(database), '--no-browser'],
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        try:
            url = app.stdout.readline().strip().split()[-1] + '/'
            for check in checks:
                check(browser, url)
        finally:
            app.terminate()
            app.wait(timeout=5)


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome',headless=True)
        try:
            run_checks(browser, verify_checkins_and_board)
            run_checks(browser, verify_autosave)
            run_checks(browser, verify_document_controls)
            run_checks(browser, verify_document_bar)
            run_checks(browser, verify_files)
            run_checks(browser, verify_stack)
            run_checks(browser, verify_workflows)
            run_checks(browser, verify_popovers)
            run_checks(browser, verify_project_lifecycle)
            run_checks(browser, verify_graph_and_filters)
            run_checks(browser, verify_home)
            run_checks(browser, verify_personal)
            run_checks(browser, verify_mail_and_office)
            run_checks(browser, verify_clips)
            run_checks(browser, verify, verify_review, verify_failures)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
