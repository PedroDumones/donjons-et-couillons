"""Atlas dans Chromium, RPC et image en mémoire, aucun accès distant."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=browser.new_page(viewport={'width':1200,'height':800})
    p.set_default_timeout(2200)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.route('**/*',lambda r:r.fulfill(body='<body></body>',content_type='text/html'))
    p.goto('https://localhost/')
    for f in ['atlas','harmonie']:p.add_style_tag(path=f+'.css')
    for f in ['board-art','atlas-notes','atlas']:p.add_script_tag(path=f+'.js')
    p.evaluate("""async()=>{
      window.dcNode=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
      window.confirmAction=async()=>true;
      const c=BoardArt.canvas(800,600);
      const blob=await new Promise(r=>c.toBlob(r));
      window.downloads=0;window.rows=[];let version=0;
      window.db={storage:{from:()=>({download:async()=>{downloads++;return {data:blob}}})},
        rpc:async(_,{p_action:k,p_data:d})=>{
          if(k==='mask')return {data:null};
          if(k==='save')rows=[{...d,id:'1',version:String(++version),mine:true,byline:'Aldric'}];
          if(k==='delete')rows=[];
          if(k!=='read')return {};
          return {data:{map:'A',atlas:d.revision?null:{revision:'r',maps:[{id:'A',w:800,h:600,name:'HautFort',file:'f',marks:[]}]},
          delta:{put:rows.filter(a=>a.version!==d.known[a.id]),remove:Object.keys(d.known).filter(id=>!rows.some(a=>a.id===id))}}}
        }};
      Atlas.open('cid',false)
    }""")
    def click(label):p.get_by_role('button',name=label,exact=True).click()
    canvas=p.locator('section>canvas')
    pin=p.locator('.atlas-pins button')
    p.wait_for_function("document.querySelector('footer').textContent.startsWith('Molette')")
    click('Annoter')
    canvas.click(position={'x':430,'y':305})
    p.get_by_label('Nom',exact=True).fill('<Tour>')
    p.get_by_label('Description').fill('Rivière')
    click('Enregistrer')
    pin.wait_for()
    def aligned():
        assert p.evaluate("""()=>{
          const c=document.querySelector('canvas').getBoundingClientRect(),b=document.querySelector('.atlas-pins button').getBoundingClientRect();
          let s=Math.min(c.width/800,c.height/600)*window.z;
          return Math.abs(b.x+b.width/2-c.x-c.width/2-(rows[0].x-.5)*800*s)<1 &&
          Math.abs(b.y+b.height/2-c.y-c.height/2-(rows[0].y-.5)*600*s)<1
        }""")
    p.evaluate('window.z=1')
    aligned()
    click('+')
    p.evaluate('z=1.25')
    aligned()
    pin.click()
    click('Modifier')
    click('Déplacer')
    canvas.click(position={'x':510,'y':340})
    click('Enregistrer')
    p.wait_for_function("rows[0].version==='2'")
    aligned()
    click('Filtres')
    p.get_by_label('Recherche').fill('inconnu')
    assert not pin.is_visible()
    p.get_by_label('Recherche').fill('rivière')
    assert pin.is_visible()
    click('Fermer')
    p.set_viewport_size({'width':390,'height':844})
    p.wait_for_timeout(120)
    aligned()
    before=pin.bounding_box()
    box=canvas.bounding_box()
    p.mouse.move(box['x']+34,box['y']+100)
    p.mouse.down()
    p.mouse.move(box['x']+54,box['y']+110)
    p.mouse.up()
    assert abs(pin.bounding_box()['x']-before['x']-20)<1
    # Une modification distante, puis une révocation au retour en ligne.
    p.evaluate("""()=>{rows.push({...rows[0],id:'2',mine:false,version:'3',x:.8,title:'Pont'});Atlas.sync('cid')}""")
    remote=p.get_by_role('button',name='Pont',exact=True)
    remote.click()
    assert not p.get_by_text('Modifier',exact=True).count()
    p.evaluate("rows.pop();window.dispatchEvent(new Event('online'))")
    remote.wait_for(state='detached')
    assert not p.locator('aside').is_visible()
    assert p.evaluate('downloads')==1
    click('Quitter')
    p.locator('dialog.atlas').wait_for(state='detached')
    p.evaluate("Atlas.open('cid',true)")
    pin.click()
    click('Supprimer')
    pin.wait_for(state='detached')
    assert not errors,errors
    print('OK Atlas PJ/MJ, filtre, position, zoom, redimensionnement, réouverture et suppression')
