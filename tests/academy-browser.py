"""Grandmaster Academy browser regression; no network room is modified by Academy."""
import os,socket,subprocess,time,re,json
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
def free_port():
    with socket.socket() as s:s.bind(('127.0.0.1',0));return s.getsockname()[1]
port=free_port();base=f'http://127.0.0.1:{port}/'
def check_layout(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),page.evaluate('[document.documentElement.scrollWidth,innerWidth]')
def view(page,name):
    page.locator('[data-tab='+name+']').click()
    panel=page.locator('[data-view='+name+']')
    expect(panel).to_be_visible()
    check_layout(page)
    return panel
def move(panel,route):
    board=panel.locator('.ac-board').last
    for square in route:board.locator('[data-square='+square+']').click()
if __name__=='__main__':
    proc=subprocess.Popen(['node','server.js'],cwd=ROOT,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    try:
        for i in range(60):
            try:
                with urlopen(base+'academy.html',timeout=1):break
            except Exception:time.sleep(.2)
        else:raise RuntimeError('Test server did not start')
        with sync_playwright() as pw:
            with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH')) as browser:
                context=browser.new_context(viewport={'width':390,'height':920},reduced_motion='reduce')
                page=context.new_page()
                page.set_default_timeout(12000)
                errors=[]
                page.on('pageerror',lambda e: errors.append(str(e)))
                page.on('dialog',lambda dialog:dialog.accept()) # synthetic explicit confirmation in test only
                page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base) else route.abort())
                page.goto(base+'academy.html')
                page.evaluate("""localStorage.setItem('coach-v1', '{"moves":1,"errors":0,"best":1,"tasks":[],"solved":0}');localStorage.setItem('checkers-academy-v1','{"errors":2}');localStorage.setItem('board-theme','walnut')""")
                campaign=page.locator('[data-view=campaign]')
                expect(campaign).to_be_visible()
                expect(campaign.locator('.ac-campaign-level')).to_have_count(15)
                campaign.get_by_role('button',name='Продолжить кампанию').click()
                expect(campaign.locator('.ac-board .ac-square')).to_have_count(64)
                move(campaign,['a3','c5'])
                expect(campaign).to_contain_text('Задание выполнено')
                assert page.evaluate('GMProfile.read().puzzles["academy-01"].stars')==3
                expect(page.locator('#ac-star-total')).to_have_text('3 ★')
                campaign.get_by_role('button',name='Задача дня · UTC').click()
                expect(campaign).to_contain_text('Дата задания:')
                tournament=view(page,'tournament')
                tournament.get_by_role('button',name='Начать турнир').click()
                expect(tournament.locator('.ac-board .ac-square')).to_have_count(64)
                move(tournament,['a3','b4'])
                workshop=view(page,'workshop')
                workshop.get_by_role('button',name='Позиция-пример').click()
                workshop.get_by_role('button',name='Проверить задачу').click()
                expect(workshop).to_contain_text('Задача проверена:')
                workshop.get_by_role('button',name='Тестировать задачу').click()
                move(workshop,['b2','d4','f6'])
                assert page.evaluate('Object.keys(GMProfile.read().workshop).length')==1
                with page.expect_download() as downloaded:workshop.get_by_role('button',name='Скачать JSON').click()
                payload=json.loads(downloaded.value.path().read_text());assert payload
                workshop.get_by_role('button',name='Сформировать ссылку').click()
                link=workshop.locator('textarea').input_value()
                assert '#workshop?data=' in link
                analysis=view(page,'analysis')
                move(analysis,['a3','b4'])
                move(analysis,['b6','a5'])
                analysis.get_by_role('button',name='В начало',exact=True).click()
                move(analysis,['c3','d4'])
                expect(analysis).to_contain_text('В дереве 4/500 позиций')
                analysis.get_by_role('button',name='Найти 3 варианта').click()
                expect(analysis).to_contain_text('Найдены кандидаты.',timeout=10000)
                assert page.evaluate('Object.keys(GMProfile.read().analyses).length')==1
                analysis.get_by_role('button',name='Экспорт в текст').click()
                assert '(' in analysis.locator('textarea').input_value()
                profile=view(page,'profile')
                expect(profile).to_contain_text('Мой прогресс')
                with page.expect_download() as downloaded:profile.get_by_role('button',name='Скачать JSON').click()
                assert json.loads(downloaded.value.path().read_text())
                # Returning to the analysis tab retains the current tree.
                analysis=view(page,'analysis');expect(analysis).to_contain_text('В дереве 4/500 позиций')
                assert page.evaluate("localStorage.getItem('coach-v1')")== '{"moves":1,"errors":0,"best":1,"tasks":[],"solved":0}'
                assert page.evaluate("localStorage.getItem('checkers-academy-v1')")=='{"errors":2}'
                assert page.evaluate("localStorage.getItem('board-theme')")=='walnut'
                for width in (320,1440):
                    page.set_viewport_size({'width':width,'height':900})
                    for name in ('campaign','tournament','workshop','analysis','profile'):view(page,name)
                assert not errors,errors
                print('Academy campaign, tournament, workshop, analysis, profile, 3 widths and preservation OK',flush=True)
                # Independent handoff from the existing game's legal position/history.
                main=page.context.new_page();main.goto(base)
                main.evaluate("loadPosition(fenToBoard('w:wMa3,bMb4,bMh6'));playMove(legalMoves(state.board,state.turn)[0],false)")
                before=main.evaluate('boardToFen(state.board,state.turn)')
                main.get_by_text('Импорт, фото и экспорт',exact=True).click()
                with main.expect_popup() as popup:main.locator('#analyzeAcademy').click()
                study=popup.value
                expect(study.locator('[data-view=analysis]')).to_contain_text('Партия загружена в отдельное дерево анализа.')
                assert main.evaluate('boardToFen(state.board,state.turn)')==before
                study.close();main.close();page.close()
                print('Main-game handoff preserves source board OK',flush=True)
    finally:
        proc.terminate()
        try:proc.wait(timeout=5)
        except subprocess.TimeoutExpired:proc.kill();proc.wait()
