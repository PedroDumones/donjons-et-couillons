"""Entrée simultanée et remplacement du tableau de bord pendant la connexion."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page()
    p.set_default_timeout(2500)
    for stop in (True,False):
        p.set_content('<main><header class="dashboard-header"></header><div id="dashboardHome"></div></main>')
        p.add_script_tag(path='dashboard.js')
        p.add_script_tag(path='sessions.js')
        p.evaluate("""()=>{
          window.loadAssets=async()=>{};
          window.joins=window.mounts=0;
          window.TableView={mount(){mounts++;return ()=>{}}};
          window.db={async rpc(name){
            if(name==='join_game_session'){joins++;await new Promise(resolve=>window.release=resolve)}
            return {data:{id:'s',ready:true,number:1}};
          }};
          GameTable.mount(document.querySelector('main'),{id:'cid'},false);
        }""")
        p.get_by_text('Rejoindre la session').evaluate('b=>{b.click();b.click()}')
        assert p.evaluate("document.querySelector('.game-room').dataset.phase==='joining' && joins===1")
        p.evaluate('async stop=>{if(stop)GameTable.stop();release();await new Promise(r=>setTimeout(r,0))}',stop)
        assert p.evaluate('mounts')==int(not stop)
        p.evaluate('GameTable.stop()')
    print('PASS double entrée, réponse tardive après arrêt')
