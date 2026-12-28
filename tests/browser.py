from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from shutil import which
from os import getenv
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=getenv('CHROMIUM_PATH') or which('chromium'))
    errors = []

    def tab(url, width=1240):
        p = b.new_page(viewport=dict(width=width, height=920))
        p.set_default_timeout(6000)
        p.on('pageerror', lambda e: errors.append(str(e)) or print(e))
        p.goto(url)
        return p
    p = tab(getenv('BASE_URL', 'http://localhost:8080/'))
    assert p.locator('.cell').count() == 64
    p.locator('#board').screenshot(path=tmp + '/photo.png')

    def move(p, a, b):
        for sq in [a, b]:
            p.click('[aria-label="' + sq + '"]')

    def check_board(page):
        page.set_viewport_size(dict(width=1366, height=768))
        frame = page.locator('.frame').bounding_box()
        assert frame['y'] + frame['height'] <= 768
        page.click('[aria-label="c3"]')
        assert page.locator('.target:not(.capture)').count() == 2
        page.click('#flip')
        assert page.locator('.cell').first.get_attribute('aria-label') == 'h1'
        for axis, direction in [('.files', 'x'), ('.ranks', 'y')]:
            labels = page.locator(axis).first.locator('span')
            assert labels.count() == 8
            assert labels.first.bounding_box()[direction] > labels.last.bounding_box()[direction]

        page.click('#theme')
        page.reload()
        assert page.locator('#theme').inner_text() == 'Орех'
        page.set_viewport_size(dict(width=320, height=700))
        assert page.evaluate('document.body.scrollWidth') == 320
        page.evaluate("loadPosition(fenToBoard('w:wMb6,bMc7,bMf6'))")
        move(page, 'b6', 'd8')
        assert page.locator('.waypoint').count() == 1
        assert page.locator('.target.capture').count() == 2
        page.click('[aria-label="g5"]')
        assert page.locator('[aria-label="g5"] .king .crown use').is_visible()
        assert page.locator('#blackCount').inner_text() == '0'
        page.click('#replay')
        page.locator('#frame').press('Home')
        assert page.locator('#blackCount').inner_text() == '2'
        assert page.locator('.king').count() == 0

    board_page = tab(p.url)
    check_board(board_page)
    board_page.close()
    move(p, 'a3', 'b4')
    p.wait_for_function('state.history.length===2')
    p.click('#replay')
    p.click('#line')
    p.click('#live')
    p.click('#undo')
    assert p.evaluate('state.history.length') == 0
    p.set_input_files('#photoInput', tmp + '/photo.png')
    p.wait_for_function('state.editor')
    assert p.evaluate('boardToFen(state.board)===boardToFen(initialBoard())')
    p.click('#newBot')
    p.evaluate('loadPosition(fenToBoard("w:bMb8,bMd8,bMf8,bMh8,bMa7,bMg7,bMb6,bMd6,bMf6,bMh6,bMe5,wMh4,wMa3,wMe3,wMb2,wMd2,wMf2,wMh2,wMa1,wMc1,wMe1,wMg1"))')
    move(p, 'h4', 'g5')
    if p.evaluate('!!pendingMove'):
        p.click('[aria-label="g5"]')
    p.wait_for_function('state.history.length===2')
    p.click('#replay')
    p.click('#line')
    assert p.evaluate('!!previewMove')
    p.click('#better')
    p.click('#practice')
    move(p, 'e3', 'd4')
    assert p.evaluate('stats.solved===1')
    p.click('#newBot')
    p.click('#copyRoom')
    p.wait_for_function('!!match')
    q = tab(p.url, 390)
    q.wait_for_function('match?.side==="b"')
    assert q.evaluate('document.body.scrollWidth') == 390
    p.wait_for_function('match.ready')
    move(p, 'a3', 'b4')
    q.wait_for_function('state.history.length===1')
    move(q, 'b6', 'a5')
    p.wait_for_function('state.history.length===2')
    p.click('#resign')
    q.wait_for_function('!!match.result')
    q.click('#again')
    p.click('#again')
    p.wait_for_function('match.game===2 && match.side==="b"')
    print('rematch OK', errors)
    assert not errors
