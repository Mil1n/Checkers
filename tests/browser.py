from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from shutil import which
from os import getenv
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=which('chromium'))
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
