# Chromium + Playwright, depuis la racine du dépôt. Serveur simulé.
from playwright.sync_api import sync_playwright
from shutil import which

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    for touch in (False, True):
        p = browser.new_page(has_touch=touch, viewport={'width':360 if touch else 980,'height':660})
        p.set_default_timeout(1600)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.route('**/*',lambda r:r.fulfill(content_type='text/html',body='<main id="room"><aside id="side"></aside></main>'))
        p.goto('https://test.local/')
        p.add_style_tag(path='bard.css')
        p.add_style_tag(content='#side{width:320px;height:540px;overflow:auto}')
        for script in ('dashboard','spell-zones','spells','bard'):
            p.add_script_tag(path=script+'.js')
        p.evaluate("""()=>{
          const h={id:'a',name:'Barde',mp:8,bard:{rank:10,version:'v1'}};
          const state={...h.bard,mp:8,pi:0,max:5,ranks:[10,10,10],spent:[],skills:{dodge:'Esquive'},
            roster:[{id:'e',name:'Loup',enemy:true},{id:'a',name:'Barde',self:true,enemy:false}]};
          window.calls=[];
          window.db={rpc(_,args){return {async abortSignal(){
            if(args.cmd==='read'&&window.delay){
              await new Promise(r=>window.release=r);
              state.pi=1;
            }
            if(args.cmd==='cast'){
              calls.push(args.d);
              if(window.fail)return {error:{message:'Action périmée'}};
              state.spent.push(args.d.n);state.mp--;return {data:{result:'Chant enregistré'}};
            }
            return {data:structuredClone(state)};
          }}}};
          window.b=Bard.mount(room,side,{id:'s'},{},false,()=>{});
          side.append(...b.controls(h,true));b.sync([h]);side.querySelector('button').click();
          window.update=()=>b.sync([{...h,bard:{...h.bard,version:'v2'}}]);
        }""")
        def click(loc):
            loc.tap() if touch else loc.click()
        prepare=p.get_by_role('button',name='Préparer',exact=True)
        prepare.first.wait_for()
        p.evaluate('()=>{window.delay=true;update()}')
        click(prepare.first)
        box=p.locator('.bard-aim')
        click(box.get_by_text('Chanter',exact=True))
        assert 'cible' in box.locator('.bard-feedback').inner_text()
        assert p.evaluate('calls.length===0')
        click(box.get_by_text('Loup',exact=True))
        p.evaluate('()=>{window.delay=false;release()}')
        assert box.locator('[aria-pressed=true]').first.get_attribute('value')=='e'
        p.evaluate("""()=>{const btn=[...document.querySelectorAll('.bard-aim button')].find(x=>x.textContent==='Chanter');btn.click();btn.click()}""")
        p.wait_for_function('calls.length===1 && !document.querySelector(".bard-aim")')
        assert p.evaluate("calls[0].targets.join()==='e' && calls[0].n===1")
        click(p.get_by_text('Soins',exact=True))
        click(prepare.first)
        click(box.get_by_text('Barde · moi'))
        p.evaluate('window.fail=true')
        click(box.get_by_text('Chanter',exact=True))
        box.get_by_text('Action périmée',exact=False).first.wait_for()
        assert p.evaluate('calls.length===2 && calls[1].n===11')
        assert box.locator('.bard-submit').is_disabled()
        click(box.get_by_text('Actualiser',exact=True))
        prepare.first.wait_for()
        click(p.get_by_text('Soutien',exact=True))
        click(prepare.first)
        click(box.get_by_text('Barde · moi'))
        p.evaluate('window.fail=false')
        click(box.get_by_text('Chanter',exact=True))
        p.wait_for_function('calls.length===3 && !document.querySelector(".bard-aim")')
        assert p.evaluate("calls[2].n===21 && calls[2].skill==='dodge' && calls[2].targets.join()==='a'")
        assert p.locator('.bard-slot').is_visible()
        assert not errors,errors
        print('OK',touch)
        p.close()
