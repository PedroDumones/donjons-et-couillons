"""Chronomètre virtuel du tableau de bord. Aucun accès Supabase."""
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for role in ('mj','player'):
        page=browser.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def route(r):
            f=Path(r.request.url.split('?')[0].removeprefix('https://local.test/') or 'index.html')
            if f.suffix in ('.html','.css','.js') and f.is_file():return r.fulfill(path=f)
            r.abort()
        page.route('**/*',route)
        page.add_init_script("""window.supabase={createClient:()=>({auth:{
            getSession:async()=>({data:{session:null}}),onAuthStateChange:fn=>window.authEvent=fn}})}""")
        page.goto('https://local.test/')
        page.evaluate("Promise.all([loadAssets('portal'),loadAssets('portal')])")
        assert page.evaluate("typeof Whiteboard==='undefined' && typeof SessionJournal==='undefined'")
        page.evaluate("""async r=>{
          userSection.classList.remove('hidden');
          const portal=document.createElement('div');portal.id='campaignPortal';userSection.append(portal);
          campaignUser={id:r};campaignProfile={role:r};
          window.calls=[];window.timers=new Map();window.channels=new Map();
          window.setInterval=(f,t)=>{timers.set(f,t);return f};
          window.clearInterval=f=>timers.delete(f);
          window.tick=ms=>new Promise(resolve=>setTimeout(resolve,ms));
          db.channel=k=>{const c={on(t,o,f){this.event=f;return this},
            subscribe(f){this.status=f;queueMicrotask(()=>f('SUBSCRIBED'));return this}};
            channels.set(k,c);return c};
          db.removeChannel=c=>{for(const [k,v] of channels)if(v===c)channels.delete(k)};
          db.from=t=>({select(){return this},eq(k,id){this.id=id;return this},single(){
            calls.push(t);return {data:{name:'A',owner_id:'mj',id:this.id}}}});
          window.game=null;window.total=0;window.slow=null;
          db.rpc=(n,a)=>{
            calls.push(n);
            if(n==='economy_action'&&!a.p_data.summary)throw Error('historique chargé');
            if(n===slow)return new Promise(r=>window.finish=r);
            const q=Promise.resolve({data:n==='current_game_session'?game:({portal_summary65:{heroes:[],powers:[]},economy_action:{balance:10},
              current_game_session:game,approval_total:total})[n]??[]});
            q.select=()=>q;return q
          };
          await openCampaign('a');await tick(20);
        }""",role)
        assert page.evaluate("typeof EquipmentBook==='undefined' && typeof CharacterCreator==='undefined'")
        page.evaluate("Promise.all([loadAssets('creator','room','board','music','atlas'),loadAssets('board','music','gear')])")
        assert page.evaluate("""()=>{
          const scripts=[...document.querySelectorAll('script[src]')].map(e=>e.src);
          return scripts.length===new Set(scripts).size && !!(CharacterCreator && SessionJournal && Whiteboard && Atlas && Ambience && PawnMenu)
        }""")
        assert page.evaluate("""()=>{
          const skills=[{skill_key:'endurance',attribute_key:'constitution',value:90},{skill_key:'dodge',attribute_key:'dexterity',value:65}];
          const item={id:1,damage_reduction:3,dodge_bonus:5,relic:{effects:{dexterity:5}}};
          const gear=[{inventory_id:1},{inventory_id:1}];
          const {rd,dodge,magic}=CharacterSheet.stats([item],gear,skills);
          const score=CharacterSheet.effective(skills[1],magic,dodge);
          CharacterSheet.transformed(skills,{dexterity:95,constitution:50},{bonus:{dodge:15}});
          return rd===5 && dodge===10 && score===75 && skills[1].value===100 &&
            CharacterSheet.stats([item],[],skills).dodge===0;
        }""")
        calls=page.evaluate('calls')
        assert calls.count('campaign_colors')==1 and 'vital_state' not in calls
        idle=page.evaluate("""async()=>{
          calls.length=0;
          for(let t=5000;t<=300000;t+=5000)for(const [fn,ms] of timers)if(t%ms===0)await fn();
          return calls.slice()
        }""")
        print(role,len(calls),'initial',len(idle),'sur 5 min')
        assert len(idle)==(12 if role=='mj' else 6)
        page.evaluate("""async()=>{
          window.channel=channels.get('portal-a');
          game={id:'s',number:5,ready:true};
          channel.event({new:{private:false}});await tick(150)
        }""")
        assert 'Session en cours' in page.inner_text('.game-card') or 'session est en cours' in page.inner_text('.game-card')
        page.evaluate("""async()=>{
          game=null;channel.event({new:{private:false}});await tick(150);
          channel.status('CHANNEL_ERROR');if(![...timers.values()].includes(10000))throw Error('repli');
          channel.status('SUBSCRIBED');await tick(150)
        }""")
        assert not page.locator('.game-card .game-open').count()
        if role=='player':
            assert page.evaluate("""async()=>{
              const old=db.rpc;
              let hidden=false;
              db.rpc=(name,args)=>name==='equipment_book'?Promise.resolve({data:hidden?[]:[
                {tile:1,group:'armes',spec:{name:'Fer',category:'weapon',description:'Fer'},price:3}]}):old(name,args);
              EquipmentBook.open('a',false);await tick(15);
              const grid=document.querySelector('.gear-pages');
              if(!grid.textContent.includes('Fer'))return false;
              hidden=true;
              [...channels].find(([k])=>k.startsWith('catalogue-'))[1].event({});
              const removed=!grid.textContent.includes('Fer');
              await tick(15);document.querySelector('.gear-book').close();await tick(15);
              db.rpc=old;
              return removed;
            }""")
        if role=='mj':
            assert page.evaluate("""async()=>{
              calls.length=0;slow='approval_total';
              const fire=()=>channel.event({new:{private:true}});
              fire();await tick(150);
              for(let i=0;i<12;i++)fire();await tick(150);
              if(calls.length!==1)return false;
              slow=null;total=7;finish({data:1});await tick(20);
              return calls.length===2 && document.querySelector('[data-approvals] small').textContent==='7 en attente'
            }""")
            assert page.evaluate("""async()=>{
              const old=db.rpc,confirm=window.confirmAction;
              window.confirmAction=async()=>true;
              let deleted,reads=0;
              db.rpc=async(name,args)=>{
                if(name==='gm_balance')return {data:{items:[],scores:{}}};
                if(args.act==='remove'){deleted=args.d;return {data:{}}}
                reads++;return {data:deleted?[]:[{id:'m',revision:'v1',doc:{name:'A',items:[]}}]}
              };
              const service=db.rpc;db.rpc=(...args)=>{const q=service(...args);q.abortSignal=()=>q;return q};
              await Trade.library('a');
              if(!document.querySelector(".trade article"))throw Error(document.querySelector(".trade").textContent);
              [...document.querySelectorAll('.trade button')].find(b=>b.textContent==='Supprimer').click();
              await tick(15);document.querySelector('.trade').close();await tick(10);
              db.rpc=old;window.confirmAction=confirm;
              return reads===1&&deleted.id==='m'&&deleted.revision==='v1'
            }""")
            assert page.evaluate("""async()=>{
              const item={tile:'x',group:'a',spec:{name:'Fer',category:'weapon',description:'Fer'},price:3,score:1,shown:false};
              const writes=[];let delay=false,release;const old=db.rpc;
              db.rpc=(name,a)=>{
                if(name!=='equipment_book')return old(name,a);
                if(a.selection){writes.push(a.shown);item.shown=a.shown}
                else if(delay)return new Promise(r=>release=()=>r({data:[{...item,shown:!item.shown}]}));
                return Promise.resolve({data:[item]})
              };
              EquipmentBook.open('a',true);await tick(20);
              const click=name=>[...document.querySelectorAll('.gear-book button')].find(x=>x.textContent===name).click();
              for(const label of ['Révéler','Masquer']){
                delay=true;click('Actualiser');click(label);await tick(10);release();await tick(10)
              }
              document.querySelector('.gear-book').close();await tick(20);db.rpc=old;
              return writes.join()==='true,false'
            }""")
        page.evaluate("""async()=>{
          EquipmentBook.open('a',campaignProfile.role==='mj');await tick(10);
          await openCampaign('b');await tick(20);
          if(document.querySelector('dialog[open]')||channels.has('portal-a'))throw Error('ancienne campagne');
          EquipmentBook.open('b',campaignProfile.role==='mj');await tick(10);
          authEvent(campaignProfile.role==='mj'?'SIGNED_OUT':'SIGNED_IN',{user:{id:'other'}});
          await tick(40)
        }""")
        assert page.evaluate("!document.querySelector('dialog[open],#campaignDashboard')&&!timers.size&&!channels.size")
        assert not errors,errors
        page.close()
    browser.close()
