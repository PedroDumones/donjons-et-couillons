// Figures locales en unités du tableau. Les poignées seules restent en pixels écran.
window.SpellZones=(()=>{
  const colors={nature:'#69cf89',elemental_magic:'#ff9045',mental_magic:'#cf92ff',summoning_magic:'#6ebdff',
    necromancy:'#50e3a8',healing_magic:'#abff80'};
  const pi=Math.PI;
  const point=(z,a,r=z.radius)=>({x:z.x+r*Math.cos(a),y:z.y+r*Math.sin(a)});
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
  const difference=(a,b)=>Math.acos(Math.max(-1,Math.min(1,Math.cos(a-b))));
  // Distance exacte au disque ou au secteur fermé, y compris les deux côtés du cône.
  function nearest(z,p){
    const d=distance(z,p), a=angle(z,p);
    if(z.half===pi || difference(a,z.dir)<=z.half) return d<=z.radius?p:point(z,a);
    const side=sign=>{
      const edge=z.dir+sign*z.half;
      return point(z,edge,Math.max(0,Math.min(z.radius,d*Math.cos(a-edge))));
    };
    const l=side(-1),r=side(1);
    return distance(l,p)<distance(r,p)?l:r;
  }
  function covers(z,p,visible){
    const q=nearest(z,p), r=p.w/2;
    if(distance(q,p)>r)return false;
    if(!visible || visible(q.x,q.y))return true;
    // Si le point le plus proche est voilé, chercher une intersection sur le reste du pion.
    for(let i=0;i<64;i++){
      const v=point(p,i*pi/32,r);
      const u=nearest(z,v);
      if(distance(u,p)<=r && visible(u.x,u.y))return true;
    }
    return false;
  }
  function editor({shape,school,caster,preview,change,redraw,exit}){
    const cone=shape==='cone', many=shape==='columns';
    const color=colors[school]||'#efc67d';
    let board=preview?.board,parts=structuredClone(preview?.parts||[]),items=[],origin,scale=1;
    let active=parts.at(-1), selected=[], signature, valid=false;
    const handles=z=>{
      const at=(a,kind,r)=>({...point(z,a,r),kind,z});
      if(cone)return [at(z.dir,'size'),at(z.dir,'turn',z.radius+32/scale),
        at(z.dir-z.half,'spread'),at(z.dir+z.half,'spread')];
      const circles=[0,pi/2,pi,-pi/2].map(a=>at(a,'size'));
      if(many)circles.push(at(-pi/4,'delete',z.radius+14/scale));
      return circles;
    };
    function hit(p){
      const layers=parts.filter(z=>z!==active).reverse();
      if(active)layers.unshift(active);
      for(const z of layers){
        const h=handles(z).find(h=>distance(h,p)<=10/scale);
        if(h)return h;
      }
      const z=layers.find(z=>distance(nearest(z,p),p)<1/scale);
      if(z)return {z,kind:cone?'turn':'move'};
    }
    function cursor(x,y){
      if(!valid)return 'not-allowed';
      return ({move:'move',turn:'grab',size:'nwse-resize',spread:'ew-resize',delete:'pointer'})[hit({x,y})?.kind]||'crosshair';
    }
    function down(x,y,shift){
      if(!valid)return ()=>{};
      const start={x,y};
      const h=shift&&many?null:hit(start);
      if(h?.kind==='delete'){
        parts=parts.filter(z=>z!==h.z);
        active=parts.at(-1);redraw();return ()=>{};
      }
      if(!h){
        const z=cone?{x:origin.x,y:origin.y,dir:angle(origin,start),half:pi/6,radius:Math.max(1,distance(origin,start))}:
          {x,y,radius:110/scale,dir:0,half:pi};
        parts=many?[...parts,z]:[z];
        active=z;redraw();
        return (u,v)=>{
          const p={x:u,y:v};
          if(distance(start,p)*scale<4)return;
          z.radius=Math.max(1/scale,distance(z,p));
          if(cone)z.dir=angle(z,p);
          redraw();
        };
      }
      const {z,kind}=h, initial={...z};
      active=z;redraw();
      return (u,v)=>{
        const p={x:u,y:v};
        if(kind==='move'){z.x=initial.x+u-x;z.y=initial.y+v-y;}
        if(kind==='size')z.radius=Math.max(1/scale,distance(z,p));
        if(kind==='turn')z.dir=initial.dir+angle(z,p)-angle(initial,start);
        if(kind==='spread')z.half=Math.max(.001,difference(angle(z,p),z.dir));
        redraw();
      };
    }
    function draw(ctx,pieces,id,zoom,visible){
      scale=zoom;
      if(!preview && board!==id){parts=[];active=null;board=id;}
      items=pieces;
      origin=items.find(p=>caster?p.hero===caster:p.mine);
      valid=board===id && (!cone||!!origin);
      const hits=new Set();
      ctx.save();
      ctx.strokeStyle=color;ctx.fillStyle=color+'38';ctx.lineWidth=2/scale;
      for(const z of valid?parts:[]){
        if(cone){z.x=origin.x;z.y=origin.y;}
        ctx.beginPath();
        if(cone)ctx.moveTo(z.x,z.y);
        ctx.arc(z.x,z.y,z.radius,z.dir-z.half,z.dir+z.half);
        ctx.closePath();ctx.fill();ctx.stroke();
        for(const p of items){
          if(cone&&p===origin)continue;
          if(school==='nature'&&p.type==='hero')continue;
          if(school==='healing_magic'&&p.type!=='hero')continue;
          if(covers(z,p,visible))hits.add(p);
        }
      }
      ctx.strokeStyle='#fff4bc';ctx.lineWidth=3/scale;
      for(const p of hits){
        ctx.beginPath();ctx.arc(p.x,p.y,p.w/2+6/scale,0,2*pi);ctx.stroke();
      }
      if(valid)for(const z of parts){
        if(cone){
          const tip=point(z,z.dir,z.radius+32/scale);
          ctx.beginPath();ctx.moveTo(z.x,z.y);ctx.lineTo(tip.x,tip.y);ctx.strokeStyle=color;ctx.lineWidth=1/scale;ctx.stroke();
        }
        for(const h of handles(z)){
          const glyph={turn:'↻',delete:'×',spread:'◆'}[h.kind];
          ctx.beginPath();ctx.arc(h.x,h.y,(glyph?10:6)/scale,0,2*pi);
          ctx.lineWidth=2/scale;ctx.strokeStyle=z===active?'#fff5ce':color;
          ctx.fillStyle=h.kind==='delete'?'#802d2b':'#211720';ctx.fill();ctx.stroke();
          if(glyph){
            ctx.fillStyle='#fff3c9';ctx.font='bold '+14/scale+'px sans-serif';
            ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(glyph,h.x,h.y);
          }
        }
      }
      ctx.restore();
      selected=[...hits];
      const next=JSON.stringify([valid,id,selected.map(p=>p.id),parts]);
      if(next!==signature){
        signature=next;
        change(selected,!valid?(board!==id?'Revenir au tableau de la proposition.':'Pion du lanceur requis.'):null);
      }
    }
    return {down,draw,cursor,exit,geometry:()=>valid&&parts.length?{board,parts:structuredClone(parts)}:null};
  }
  return {editor,covers};
})();
