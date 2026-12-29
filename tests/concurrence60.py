"""Combat Chromium, MJ + quatre PJ. Transport local avec latence et lecture inversée."""
from playwright.sync_api import sync_playwright
from collections import Counter
import copy
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    pages=[browser.new_page() for i in range(5)]
    mj=pages[0]
    calls=Counter()
    errors=[]
    state=dict(active=True,revision=1,fight='f',heroes=[dict(id='h',name='Héros')],attacks=[],enemies=[])
    def enemy(key,visible):
        return dict(id=key,name=key,visible=visible,hp=15,maximum=15,damage=0,attack=50,formula='1D6',reduction=0)
    state['enemies'].append(enemy('Garde',True))
    def rpc(master,name,a):
        calls[name]+=1
        if name=='combat_read':
            result=copy.deepcopy(state)
            if not master:
                result['enemies']=[dict(id=e['id'],name=e['name'],damage=e['damage']) for e in state['enemies'] if e['visible']]
            return result
        assert master
        if name=='attack_action':
            calls['attack:'+a['p_request']]+=1
        else:
            assert a['p_revision']==state['revision'],a
            d=a['p_data']
            if a['p_action']=='damage':
                state['enemies'][0]['hp']-=d['amount']
                state['enemies'][0]['damage']+=d['amount']
            elif a['p_action']=='spawn':
                state['enemies'].append(enemy(d['id'],name=='combat_reinforcement'))
            elif a['p_action']=='visibility':
                next(e for e in state['enemies'] if e['id']==d['id'])['visible']=True
            else:raise AssertionError(a)
        state['revision']+=1
        return state['enemies'][-1]['id']
    for p in pages:
        p.set_default_timeout(3000)
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.route('**/*',lambda r:r.fulfill(body='<body></body>',content_type='text/html'))
        p.goto('https://test.local/')
        p.expose_function('transport',rpc)
        p.set_content('<main class="game-room"><header class="table-top"><div id="actions"></div></header></main>')
        for f in ('dashboard','movement','couleurs','table','catalogue','trade','wares','aurore','dice','registre','bard','nature','personal','filou','bibliotheque','pawn-menu','attacks','combat'):
            p.add_script_tag(path=f+'.js')
        p.evaluate("""master=>{
          let slow=false,boot=master;
          window.lag=()=>slow=true;
          window.counts={board:0,log:0,signals:0};
          window.db={rpc:(name,args)=>({abortSignal:async()=>{
            const delay=slow?650:65;slow=false;
            if(boot){boot=false;await new Promise(r=>window.initDone=r)}
            const data=await transport(master,name,args);
            await new Promise(r=>setTimeout(r,delay));return {data}
          }})};
          NpcLibrary.open=(_,opts)=>window.library=opts;
          window.bags={announce(){counts.signals++}};
          window.stopFight=Combat.mount(document.querySelector('main'),actions,{id:'s',clock:{watch:()=>()=>{}}},
            master,{sync(){counts.log++}},{camera:()=>({board:'b'}),refresh(){counts.board++},reveal(){counts.board++}},bags);
        }""",p==mj)
    assert mj.get_by_text('⚔ Combat…',exact=True).is_disabled()
    mj.evaluate('initDone()')
    mj.get_by_text('Gérer les ennemis',exact=True).click()
    mj.get_by_text('Bibliothèque',exact=True).click()
    mj.locator('.battle-card .battle-editor input[type=checkbox]').first.evaluate('b=>b.click()')
    mj.evaluate("""()=>{
      lag(); bags.refreshCombat();
      const f=document.querySelector('.battle-card .battle-editor');
      f.requestSubmit();f.requestSubmit();
      const minus=document.querySelector('.battle-meter button');
      for(let i=0;i<5;i++)minus.click();
      window.results=[];
      for(const id of ['A','B','C'])library.spawn({id},true).then(v=>results.push(v));
    }""")
    mj.wait_for_function('results.length===3',timeout=6500)
    print(calls,mj.evaluate('[counts,results]'),errors)
    assert state['enemies'][0]['hp']==10 and len(state['enemies'])==4 and calls['attack_action']==1
    assert mj.locator('.battle-meter').first.inner_text().find('10 / 15')>=0
    for p in pages[1:]:
        p.evaluate('bags.refreshCombat()')
    for p in pages[1:]:
        p.wait_for_function("document.querySelectorAll('.enemy-entry').length===4")
    assert mj.evaluate('counts')==dict(log=1,board=2,signals=1)
    mj.evaluate('''()=>{
      for(const form of [...document.querySelectorAll('.battle-card .battle-editor')].slice(1,3)){
        const target=form.querySelector('input[type=checkbox]');
        if(!target.checked)target.click();
        form.requestSubmit();form.requestSubmit();
      }
    }''')
    mj.wait_for_function("document.querySelector('.battle:not(.orders)').dataset.phase==='ready'")
    assert calls['attack_action']==3
    assert not errors,errors
    browser.close()
