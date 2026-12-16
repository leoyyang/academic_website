(function () {
  'use strict';
  document.querySelectorAll('[data-research-map]').forEach(function(root) {
    var data=JSON.parse(root.querySelector('.rm-data').textContent), papers=data.projects.filter(function(p){return p.area;});
    var zh=root.dataset.lang==='zh', reduced=matchMedia('(prefers-reduced-motion: reduce)');
    var ns='http://www.w3.org/2000/svg', view='connections', field='', hot='', pinned='', dragging=null;
    var frame=0, last=0, inside=true, ready=false, mobile=false, W=1000,H=480;
    var canvas=root.querySelector('.rm-canvas'), pop=root.querySelector('.rm-pop'), hint=root.querySelector('.rm-hover');
    var nodes=[],byId={},edges=[],labels=[],cursor=null;
    var positions={mining_disaster:[185,205],media_factions:[155,270],building_wall:[320,350],gaslighting:[225,355],prostitution:[360,170],biting_hand:[450,110],robot_emission:[565,125],job_ads_pulse:[540,255],tracker:[575,330],interpretable_text:[650,320],ai_loan:[725,225],gazetteer:[725,420],ai_reproducibility:[800,340],replication_certification:[855,420],reproai:[875,300],certify:[920,390]};
    var offsets=[[-30,-25],[17,-38],[39,8],[-4,32],[-40,26],[21,42],[-8,2]];
    var anchors={Media:[200,275],Labor:[490,145],GenAI:[805,310]};
    function tr(en,cn){return zh?cn:en;}
    function axis(v){return {v:v,t:v,d:0};}
    function spring(s,dt,snap){
      if(snap){s.v=s.t;s.d=0;return false;}
      var x=s.v-s.t,w=18,decay=Math.exp(-w*dt),step=(s.d+w*x)*dt;
      if(Math.abs(x)<.015&&Math.abs(s.d)<.04){s.v=s.t;s.d=0;return false;}
      s.v=s.t+(x+step)*decay;s.d=(s.d-w*step)*decay;return true;
    }
    function el(tag,attrs,parent){var e=document.createElementNS(ns,tag);Object.keys(attrs||{}).forEach(function(k){e.setAttribute(k,attrs[k]);});if(parent)parent.appendChild(e);return e;}
    function member(p,id){return p.area===id||p.also.indexOf(id)!==-1;}
    function wake(){root.dataset.motion='running';if(!frame){last=0;frame=requestAnimationFrame(tick);}}
    var svg=el('svg',{viewBox:'0 0 1000 480',role:'group','aria-label':tr('Research map: Media, Labor, GenAI. Point to see connections, select to read.','研究图谱：Media、Labor、GenAI。移近节点查看联系，点选查看详情。')},canvas);
    var eg=el('g',{'class':'rm-edges','aria-hidden':'true'},svg), ng=el('g',{},svg), lg=el('g',{},svg);
    function baseAnchor(id){if(!mobile)return anchors[id];return {Media:[145,170],Labor:[445,160],GenAI:[310,430]}[id];}
    function spot(n){
      if(view==='connections'){var p=positions[n.p.id];return mobile?[p[0]*.5+40,p[1]*1.15+55]:p;}
      var a=baseAnchor(n.p.area),own=nodes.filter(function(x){return x.p.area===n.p.area;}),i=own.indexOf(n),o=offsets[i],s=mobile?1.25:1;
      return [a[0]+o[0]*s,a[1]+o[1]*s];
    }
    function active(){return pinned||hot;}
    function targets(){
      var id=active(),n=byId[id];
      labels.forEach(function(l){l.el.setAttribute('aria-pressed',String(l.id===field));});
      nodes.forEach(function(q){
        var tx=q.bx,ty=q.by;
        if(!reduced.matches&&hot&&byId[hot]&&q.p.id!==hot){
          var h=byId[hot],dx=q.bx-h.bx,dy=q.by-h.by,d=Math.hypot(dx,dy)||1;
          if(d<100){var push=14*Math.pow(1-d/100,2);tx+=dx/d*push;ty+=dy/d*push;}
        } else if(!reduced.matches&&cursor&&!hot&&!dragging){
          var dx=q.bx-cursor.x,dy=q.by-cursor.y,d=Math.hypot(dx,dy)||1;
          if(d<105){var u=d/105,f=9*6.75*u*(1-u)*(1-u);tx+=dx/d*f;ty+=dy/d*f;}
        }
        q.x.t=tx;q.y.t=ty;
        q.r.t=reduced.matches?1:(q.p.id===hot?1.55:q.p.id===pinned?1.28:1);
        q.a.t=n?(q===n||n.neighbors.has(q.p.id)?1:.16):(field&&!member(q.p,field)?.18:1);
      });
      wake();
    }
    function local(ev){var m=svg.getScreenCTM();if(!m)return {x:0,y:0};return new DOMPoint(ev.clientX,ev.clientY).matrixTransform(m.inverse());}
    function htmlPosition(n){var rect=canvas.getBoundingClientRect();return {x:n.x.v/W*rect.width,y:n.y.v/H*rect.height};}
    function placeOverlay(){
      var n=byId[hot||pinned];
      if(n&&hot){
        hint.hidden=false;hint.textContent=n.p.label;
        var pos=htmlPosition(n),width=canvas.clientWidth;
        hint.style.left=Math.max(5,Math.min(width-hint.offsetWidth-5,pos.x-hint.offsetWidth/2))+'px';
        hint.style.top=Math.max(0,pos.y-(mobile?29:36)-hint.offsetHeight)+'px';
      }else hint.hidden=true;
      if(pinned&&!pop.hidden){
        var p=htmlPosition(byId[pinned]),cw=canvas.clientWidth,ch=canvas.clientHeight,pw=pop.offsetWidth,ph=pop.offsetHeight;
        var left=p.x+25;if(left+pw>cw-5)left=p.x-pw-25;
        pop.style.left=Math.max(5,Math.min(cw-pw-5,left))+'px';
        pop.style.top=Math.max(8,Math.min(ch-ph-8,p.y-ph*.38))+'px';
      }
    }
    function tick(time){
      frame=0;var dt=last?Math.min((time-last)/1000,.05):1/60;last=time;
      var snap=reduced.matches||document.hidden||!inside,moving=false,id=active();
      nodes.forEach(function(n){
        if(!dragging||dragging.n!==n||!dragging.moved){moving=spring(n.x,dt,snap)||moving;moving=spring(n.y,dt,snap)||moving;}
        moving=spring(n.a,dt,snap)||moving;moving=spring(n.r,dt,snap)||moving;
        n.g.setAttribute('transform','translate('+n.x.v.toFixed(2)+' '+n.y.v.toFixed(2)+')');n.g.style.opacity=n.a.v;
        n.shape.setAttribute('transform','scale('+n.r.v.toFixed(3)+')');
      });
      edges.forEach(function(e){
        var a=e.a,b=e.b,isActive=id&&(id===a.p.id||id===b.p.id);
        var dx=b.x.v-a.x.v,dy=b.y.v-a.y.v;
        var bend=(a.p.area===b.p.area?0:1)*Math.min(28,Math.hypot(dx,dy)*.075);
        e.el.setAttribute('d','M'+a.x.v+' '+a.y.v+' Q'+((a.x.v+b.x.v)/2-dy/Math.max(1,Math.hypot(dx,dy))*bend)+' '+((a.y.v+b.y.v)/2+dx/Math.max(1,Math.hypot(dx,dy))*bend)+' '+b.x.v+' '+b.y.v);
        e.el.style.opacity=id?(isActive?.8:.025):(view==='connections'?.35:(a.p.area===b.p.area?.24:.3));
        e.el.setAttribute('stroke-width',isActive?1.7:(a.p.area!==b.p.area?1.5:1));
      });
      labels.forEach(function(l){moving=spring(l.x,dt,snap)||moving;moving=spring(l.y,dt,snap)||moving;l.el.setAttribute('transform','translate('+l.x.v+' '+l.y.v+')');l.el.style.opacity=id?.35:(field&&field!==l.id?.35:1);});
      placeOverlay();root.dataset.motion=moving||frame?'running':'idle';if(moving&&!frame)frame=requestAnimationFrame(tick);else if(!moving)last=0;
    }
    function layout(){
      mobile=canvas.clientWidth<650;root.classList.toggle('rm-mobile',mobile);W=mobile?600:1000;H=mobile?600:480;
      svg.setAttribute('viewBox','0 0 '+W+' '+H);
      nodes.forEach(function(n){var p=spot(n);n.bx=p[0];n.by=p[1];if(!ready){n.x.v=p[0];n.y.v=p[1]+12;}});
      labels.forEach(function(l){
        var a=baseAnchor(l.id),pos;
        if(view==='tags')pos=[a[0],a[1]+(l.id==='GenAI'?95:-91)];
        else pos=mobile?{Media:[105,155],Labor:[275,105],GenAI:[495,570]}[l.id]:{Media:[165,135],Labor:[485,52],GenAI:[857,190]}[l.id];
        l.x.t=pos[0];l.y.t=pos[1];if(!ready){l.x.v=pos[0];l.y.v=pos[1];}
      });
      ready=true;root.querySelectorAll('[data-view]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.view===view));});targets();
    }
    function closePop(restore){var old=pinned;pinned='';pop.hidden=true;if(restore&&byId[old])byId[old].g.focus({preventScroll:true});targets();}
    function select(n,keyboard){
      if(pinned===n.p.id){closePop(keyboard);return;}
      pinned=n.p.id;field='';var p=n.p;
      root.querySelector('.rm-pop-tag').textContent=[p.area].concat(p.also).join(' + ');
      root.querySelector('.rm-pop-title').textContent=p.title;
      root.querySelector('.rm-pop-venue').textContent=p.venue;
      root.querySelector('.rm-pop-description').textContent=p.description;
      var link=root.querySelector('.rm-pop-link');link.href=p.url;link.textContent=tr(p.kind==='paper'?'Paper & details ↗':'Open tool ↗',p.kind==='paper'?'论文与详情 ↗':'打开工具 ↗');
      root.querySelector('.rm-pop-related').textContent=tr(n.neighbors.size+' research connections',n.neighbors.size+' 条研究联系');
      pop.hidden=false;placeOverlay();targets();if(keyboard)root.querySelector('.rm-close').focus();
    }
    papers.forEach(function(p){
      var g=el('g',{'class':'rm-node rm-'+p.area,tabindex:0,role:'button','aria-label':p.title,'aria-haspopup':'dialog','data-id':p.id},ng);
      el('circle',{r:22,'class':'rm-hit'},g);
      var shape=el('g',{'class':'rm-glyph'},g);
      if(p.kind==='tool')el('path',{d:'M0 -11 L11 0 L0 11 L-11 0 Z','class':'rm-mark rm-tool'},shape);
      else el('circle',{r:10,'class':'rm-mark '+(p.published?'rm-published':'rm-working')},shape);
      if(p.also.length)el('path',{d:'M-12 6 A13.4 13.4 0 0 0 12 6','class':'rm-cross rm-'+p.also[0]},shape);
      var n={p:p,g:g,shape:shape,x:axis(0),y:axis(0),r:axis(1),a:axis(1),neighbors:new Set(),bx:0,by:0};nodes.push(n);byId[p.id]=n;
      g.addEventListener('pointerenter',function(e){if(e.pointerType!=='touch'&&!dragging){hot=p.id;targets();}});
      g.addEventListener('pointerleave',function(){if(!dragging){hot='';targets();}});
      g.addEventListener('focus',function(){hot=p.id;targets();});g.addEventListener('blur',function(){hot='';targets();});
      g.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();select(n,true);}if(e.key==='Escape')closePop(true);});
      g.addEventListener('pointerdown',function(e){if(e.button!==0||e.pointerType==='touch')return;var p=local(e);dragging={n:n,pointer:e.pointerId,start:p,x:n.x.v,y:n.y.v,moved:false,history:[]};g.setPointerCapture(e.pointerId);});
      g.addEventListener('pointermove',function(e){if(!dragging||dragging.n!==n)return;var p=local(e),d=dragging,dx=p.x-d.start.x,dy=p.y-d.start.y;if(!d.moved&&Math.hypot(dx,dy)<7)return;d.moved=true;n.x.v=Math.max(30,Math.min(W-30,d.x+dx));n.y.v=Math.max(35,Math.min(H-35,d.y+dy));d.history.push({x:n.x.v,y:n.y.v,t:e.timeStamp});d.history=d.history.filter(function(h){return e.timeStamp-h.t<90;});e.preventDefault();wake();});
      function release(e){if(!dragging||dragging.n!==n)return;var d=dragging;dragging=null;if(g.hasPointerCapture(e.pointerId))g.releasePointerCapture(e.pointerId);if(d.moved){suppress=true;setTimeout(function(){suppress=false;},0);var h=d.history,f=h[0],l=h[h.length-1];if(f&&l&&l.t>f.t&&e.timeStamp-l.t<100){n.x.d=(l.x-f.x)/((l.t-f.t)/1000);n.y.d=(l.y-f.y)/((l.t-f.t)/1000);}}hot='';targets();}
      g.addEventListener('pointerup',release);g.addEventListener('pointercancel',release);g.addEventListener('lostpointercapture',release);
    });
    data.connections.forEach(function(c){
      var a=byId[c.from],b=byId[c.to];if(!a||!b)return;a.neighbors.add(c.to);b.neighbors.add(c.from);
      var e=el('path',{'class':'rm-edge','data-from':c.from,'data-to':c.to},eg);el('title',{},e).textContent=zh?c.zh:c.en;edges.push({a:a,b:b,el:e});
    });

    data.areas.forEach(function(a){var g=el('g',{'class':'rm-tag rm-'+a.id,role:'button',tabindex:0,'aria-label':a.id,'aria-pressed':'false'},lg);var text=el('text',{'text-anchor':'middle',y:0},g);text.textContent=a.id;
      function focusField(){field=field===a.id?'':a.id;pinned='';pop.hidden=true;hot='';cursor=null;labels.forEach(function(l){l.el.setAttribute('aria-pressed',String(l.id===field));});targets();}
      g.addEventListener('click',function(e){e.stopPropagation();focusField();});g.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();focusField();}});labels.push({id:a.id,el:g,x:axis(0),y:axis(0)});
    });
    var suppress=false;
    svg.addEventListener('pointermove',function(e){if(e.pointerType==='touch'||dragging)return;cursor=local(e);if(!hot)targets();});
    svg.addEventListener('pointerleave',function(){cursor=null;if(!dragging){hot='';targets();}});
    svg.addEventListener('click',function(e){
      if(suppress){suppress=false;return;}
      if(e.target.closest('.rm-tag'))return;
      var p=local(e),nearest=null,best=mobile?42:24;
      nodes.forEach(function(n){var d=Math.hypot(p.x-n.x.v,p.y-n.y.v);if(d<best){best=d;nearest=n;}});
      if(nearest)select(nearest,false);else closePop(false);
    });
    root.querySelectorAll('[data-view]').forEach(function(b){b.addEventListener('click',function(){view=b.dataset.view;pinned='';hot='';cursor=null;pop.hidden=true;layout();});});
    root.querySelector('.rm-close').addEventListener('click',function(){closePop(true);});
    root.querySelector('.rm-reset').addEventListener('click',function(){view='connections';field='';hot='';pinned='';cursor=null;pop.hidden=true;layout();});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&pinned)closePop(true);});
    document.addEventListener('click',function(e){if(pinned&&!root.contains(e.target))closePop(false);});
    document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',targets);
    root.querySelector('.rm-visual').hidden=false;root.querySelector('.rm-reset').hidden=false;root.querySelector('.rm-directory').open=false;
    var lastWidth=0;new ResizeObserver(function(){if(canvas.clientWidth!==lastWidth){lastWidth=canvas.clientWidth;layout();}}).observe(canvas);
    if('IntersectionObserver'in window)new IntersectionObserver(function(entries){inside=entries[0].isIntersecting;wake();},{rootMargin:'150px'}).observe(root);
    layout();
  });
}());
