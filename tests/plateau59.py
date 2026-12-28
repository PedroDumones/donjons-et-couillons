"""Depuis la racine, avec Chromium et Playwright. Réseau et horloge de session simulés."""
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    p = browser.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('**/*',lambda r:r.fulfill(content_type='text/html',body='<div id="surface"></div>'))
    p.goto('https://test.local/')
    p.add_style_tag(path='whiteboard.css')
    p.add_style_tag(content='#surface{position:fixed;inset:0}canvas{width:100%;height:100%}')
    for f in ['dashboard','movement','board-art','whiteboard']:
        p.add_script_tag(path=f+'.js')
    p.evaluate("""()=>{
      const img=BoardArt.canvas(32,32).toDataURL();
      const items=Array.from({length:500},(_,id)=>({
        id:String(id),type:id<20?'image':id<60?'token':'rect',portrait:img,asset:id<20?img:null,
        x:id%30*20,y:Math.floor(id/30)*20,w:14,h:14,color:'#975624'
      }));
      window.doc={id:'a',title:'A',active:true,revision:1,scene:{items,fog:false},enemies:[]};
      window.sent=[];window.saved=[];window.channels=0;window.pawns={};
      window.db={
        from:()=>({select(){return this},eq(){return this},single:async()=>({data:{image:img}})}),
        channel(_,options){
          if(!options.config.private)throw Error('canal public');
          channels++;
          return {state:'joined',on(){return this},subscribe(){return this},async send(m){sent.push(m)}};
        },
        removeChannel(){channels--},
        async rpc(name,a){
          if(name==='board_live_read')return {data:structuredClone(doc)};
          if(name!=='board_gesture')throw Error(name);
          saved.push(a.p_data);
          await new Promise(r=>setTimeout(r,350));
          doc.scene.items.push(a.p_data.stroke);
          return {data:{revision:++doc.revision,pixels:'p'+doc.revision}};
        }
      };
      window.stop59=Whiteboard.mount(surface,{id:'m'},{id:'s'},true,null,pawns);
    }""")
    p.wait_for_function("pawns.camera()?.board==='a'",timeout=3500)
    p.locator('[data-tool=pen]').click()
    def stroke(y):
        p.mouse.move(400,y)
        p.mouse.down()
        p.mouse.move(630,y+12,steps=6)
        p.mouse.up()
    stroke(300)
    stroke(340)
    p.wait_for_function('doc.revision===3',timeout=3000)
    assert p.evaluate("saved.length===2 && sent.length>0 && saved.every(a=>!a.scene && a.stroke.type==='pen')")
    p.evaluate("doc.id='b';doc.scene.fog=true;doc.revision=1;sent.length=0;pawns.refresh()")
    p.wait_for_function("pawns.camera()?.board==='b'")
    stroke(380)
    p.wait_for_function("doc.revision===2")
    assert p.evaluate('!sent.length && channels===1')
    p.evaluate("stop59()")
    assert p.evaluate('channels===0')
    assert not errors, errors
    browser.close()
    print('PASS 500 objets, gestes rapprochés, changement, brouillard et nettoyage')
