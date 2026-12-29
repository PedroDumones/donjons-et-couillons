"""Simule un rechargement après validation serveur, avant la réponse du placement."""
from playwright.sync_api import sync_playwright
from collections import Counter
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page()
    p.set_default_timeout(3200)
    p.route('**/*',lambda r:r.fulfill(body='<body></body>',content_type='text/html'))
    records={}
    calls=Counter()
    def commit(command,model):
        calls[model]+=1
        assert records.setdefault(command,model)==model
        return sum(calls.values())
    p.expose_function('commit',commit)
    def enter():
        p.add_script_tag(path='bibliotheque.js')
        p.evaluate("""()=>{
          window.signals=[];window.powerCalls=0;
          window.GmPower=async()=>{powerCalls++;return {controls:()=>v=>v,gauge:()=>''}};
          const list={categories:[],items:['A','B','C'].map(id=>({id,name:id,details:{}}))};
          window.db={rpc:(name,args)=>name==='npc_library'?Promise.resolve({data:list}):{
            async abortSignal(){
              const n=await commit(args.p_command,args.p_data.id);
              if(n===1){window.committed=true;await new Promise(()=>{});}
              await new Promise(resolve=>setTimeout(resolve,70));return {data:list};
            }}};
          NpcLibrary.open('c',{view:()=>({board:'b',x:10,y:15}),changed:event=>signals.push(event)})
        }""")
        p.locator('.npc-cards article').first.wait_for()
    p.goto('https://test.local/')
    enter()
    buttons=p.get_by_text('Placer au centre',exact=True)
    buttons.first.click()
    p.wait_for_function('window.committed')
    p.reload()
    enter()
    buttons.evaluate_all('buttons=>buttons.forEach(b=>{b.click();b.click()})')
    p.wait_for_function('signals.length===1')
    assert calls=={'A':2,'B':1,'C':1} and sorted(records.values())==['A','B','C']
    assert p.evaluate('powerCalls')==1
    print('PASS 4 appels dont 1 reprise, 3 placements, 1 signal de changement')
