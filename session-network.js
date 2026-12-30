// Transport limité aux lectures de la table. Aucune relance dans cette couche.
window.SessionNetwork=(()=>{
    const reads=new Set(['vital_state','combat_read','board_read','board_live_read',
        'magic_read','table_updates','table_companions','current_game_session','pending_bags']);
    let current,portal;
    const dashboardReads=new Set(['portal_summary65','approval_total','current_game_session','pending_bags',
      'magic_read','vital_state','combat_read']);
    function openPortal(){
        portal?.stop();
        portal=createScope();
    }
    function start(){
        current?.stop();
        current=createScope();
        return current.stop;
    }
    function createScope(){
        const lifetime=new AbortController();
        const scope={slots:3,queue:new Set(),pending:new Map(),failures:new Map(),signal:lifetime.signal,stop(){
            if(current===scope)current=null;
            lifetime.abort();
            scope.pending.clear();
            scope.failures.clear();
        }};
        return scope;
    }
    function wait(ms,signal){
        return new Promise((resolve,reject)=>{
            signal.throwIfAborted();
            const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve()},ms);
            function cancel(){clearTimeout(timer);reject(signal.reason)}
            signal.addEventListener('abort',cancel,{once:true});
        });
    }
    // Plafond par onglet pour les projections SQL uniquement.
    function enter(scope,signal){
        signal.throwIfAborted();
        if(scope.slots){scope.slots--;return}
        return new Promise((resolve,reject)=>{
            function grant(){signal.removeEventListener('abort',cancel);resolve()}
            function cancel(){scope.queue.delete(grant);reject(signal.reason)}
            scope.queue.add(grant);
            signal.addEventListener('abort',cancel,{once:true});
        });
    }
    function leave(scope){
        const next=scope.queue.values().next().value;
        if(!next){scope.slots++;return}
        scope.queue.delete(next);
        next();
    }
    async function send(scope,op,url,options,signal){
        const prev=scope.failures.get(op);
        const delay=(prev?.until||0)-performance.now();
        if(delay>0)await wait(delay,signal);
        signal=AbortSignal.any([signal,AbortSignal.timeout(15000)]);
        function slow(){
            if(scope.signal.aborted || scope.failures.get(op)!==prev)return;
            const n=Math.min(5,(prev?.n||0)+1);
            scope.failures.set(op,{n,until:performance.now()+Math.min(30000,2000*2**(n-1)*(.85+.3*Math.random()))});
        }
        const limited=op!=='events' && op!=='current_game_session';
        if(limited)await enter(scope,signal);
        try{
            signal.throwIfAborted();
            const response=await fetch(url,{...options,signal});
            if(response.status>=500 || [408,429].includes(response.status))slow();
            else if(scope.failures.get(op)===prev)scope.failures.delete(op);
            return response;
        }catch(e){
            if(!signal.aborted || signal.reason?.name==='TimeoutError')slow();
            throw e;
        }finally{if(limited)leave(scope)}
    }
    async function transport(input,options={}){
        const scope=current||portal;
        if(!scope || !AbortSignal.any || input instanceof Request)return fetch(input,options);
        const url=new URL(input,location.href);
        const method=(options.method||'GET').toUpperCase();
        const name=url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
        let body;
        try{body=JSON.parse(options.body||'{}')}catch{}
        const sheet=method==='GET' && url.pathname==='/rest/v1/characters' &&
            url.searchParams.get('select')?.includes('character_skills(');
        const outside=!current;
        const portalRead=outside && method==='POST' && body && (dashboardReads.has(name) ||
            (name==='equipment_book' && !body.selection) ||
            (name==='campaign_colors' && !body.choice) ||
            (name==='economy_action' && body.p_action==='read') ||
            (name==='trade_action' && ['library','audit'].includes(body.act)));
        const read=portalRead || sheet || (method==='GET' && url.pathname==='/rest/v1/session_events') ||
            (method==='POST' && body && (reads.has(name) ||
             (name==='book_action' && ['reviews','index','read'].includes(body.p_action)) ||
             (name==='inventory_action' && body.p_action==='read') ||
             (name==='hero_reviews' && body.p_action==='read') ||
             (name==='rogue_book' && body.cmd==='read')));
        if(!read){
            if(!url.pathname.startsWith('/rest/v1/') || method==='GET' || name==='table_heartbeat')
                return fetch(input,options);
            // Une actualisation après écriture ne doit pas rejoindre une lecture antérieure.
            scope.pending.clear();
            try{return await fetch(input,options)}finally{scope.pending.clear()}
        }
        const op=sheet?'sheet':name==='book_action'?'book:'+body.p_action:name==='table_updates'?'delta:'+Object.keys(body.p_known||{}).sort().join(','):name||'events';
        const fingerprint=portalRead && name==='trade_action'?JSON.stringify({...body,d:{...body.d,request:undefined}}):options.body;
        const key=JSON.stringify([url.href,method,fingerprint,[...new Headers(options.headers)]]);
        const {signal}=options;
        signal?.throwIfAborted();
        let task=scope.pending.get(key);
        if(!task){
            const controller=new AbortController();
            task={controller,count:0};
            scope.pending.set(key,task);
            task.promise=send(scope,op,input,options,AbortSignal.any([controller.signal,scope.signal]))
              .finally(()=>{if(scope.pending.get(key)===task)scope.pending.delete(key)});
        }
        task.count++;
        let cancel;
        try{
            const result=signal?await Promise.race([task.promise,new Promise((_,reject)=>{
                cancel=()=>reject(signal.reason);
                signal.addEventListener('abort',cancel,{once:true});
            })]):await task.promise;
            return task.count>1?result.clone():result;
        }finally{
            if(cancel)signal.removeEventListener('abort',cancel);
            if(!--task.count && scope.pending.get(key)===task){
                scope.pending.delete(key);
                task.controller.abort(signal?.reason);
            }
        }
    }
    return {start,fetch:transport,portal:openPortal,closePortal(){portal?.stop();portal=null;}};
})();
