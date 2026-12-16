(function () {
  'use strict';
  document.querySelectorAll('[data-research-map]').forEach(function (root) {
    var data = JSON.parse(root.querySelector('.rm-data').textContent);
    var projects = data.projects, areas = data.areas, mapped = projects.filter(function (p) { return !!p.area; });
    var zh = root.dataset.lang === 'zh', kind = 'all', field = '', hover = '', selected = '';
    var reduced = matchMedia('(prefers-reduced-motion: reduce)');
    var canvas = root.querySelector('.rm-canvas'), svg = root.querySelector('.rm-links');
    var dialog = root.querySelector('.rm-detail'), sheet = root.querySelector('.rm-sheet');
    var directory = root.querySelector('.rm-directory'), nodes = [], links = [];
    var frame = 0, lastTime = 0, inView = true, ready = false, mobile = false, width = 0, height = 0;
    var dragging = null, closing = false, oldOverflow = '', savedFocus = null;
    var segment = axis(0), panel = axis(0), ns = 'http://www.w3.org/2000/svg';
    function tr(en, cn) { return zh ? cn : en; }
    function axis(value) { return {value:value, target:value, velocity:0, damping:1, response:.36}; }
    // Exact damped-spring integration keeps position and velocity continuous on retarget.
    function advance(s, dt, instant) {
      if (instant) { s.value = s.target; s.velocity = 0; return false; }
      var d = s.value - s.target, w = 2 * Math.PI / s.response, z = s.damping;
      if (Math.abs(d) < .025 && Math.abs(s.velocity) < .04) { s.value = s.target; s.velocity = 0; return false; }
      var decay = Math.exp(-z * w * dt);
      if (z === 1) {
        var step = (s.velocity + w * d) * dt;
        s.value = s.target + (d + step) * decay;
        s.velocity = (s.velocity - w * step) * decay;
      } else {
        var wd = w * Math.sqrt(1-z*z), c = Math.cos(wd*dt), sn = Math.sin(wd*dt);
        s.value = s.target + decay * (d*c + (s.velocity+z*w*d)/wd*sn);
        s.velocity = decay * (s.velocity*c - (z*w*s.velocity+w*w*d)/wd*sn);
      }
      return true;
    }
    function member(p, id) { return p.area === id || p.also.indexOf(id) !== -1; }
    function matches(p) { return (kind === 'all' || p.kind === kind) && (!field || member(p, field)); }
    function related(a,b) { return areas.some(function(f) { return member(a,f.id) && member(b,f.id); }); }
    function html(tag, cls, parent, text) {
      var el = document.createElement(tag); el.className = cls;
      if (text !== undefined) el.textContent = text;
      if (parent) parent.appendChild(el);
      return el;
    }
    function wake() { root.dataset.motion='running'; if (!frame) { lastTime = 0; frame = requestAnimationFrame(tick); } }
    function paintNode(n) {
      n.el.style.transform = 'translate3d('+n.x.value.toFixed(2)+'px,'+n.y.value.toFixed(2)+'px,0)';
      n.body.style.transform = 'scale('+n.scale.value.toFixed(4)+')';
      n.el.style.opacity = n.alpha.value.toFixed(3);
      n.el.style.visibility = n.alpha.value < .015 && !n.eligible ? 'hidden' : 'visible';
    }
    function paintLinks() {
      links.forEach(function (l) {
        var n=l.node, index=areas.findIndex(function(a){return a.id===l.field;});
        var start=(index+.5)*width/3, x=n.x.value+8, y=n.y.value+n.h/2;
        var bend = Math.min(90,Math.max(28,y*.3));
        // Endpoints follow the live card position during dragging and spring motion.
        l.el.setAttribute('d','M'+start+' 0 C'+start+' '+bend+' '+(x-38)+' '+(y-34)+' '+x+' '+y);
        var active = hover === n.p.id || selected === n.p.id || field === l.field;
        l.el.style.opacity = mobile ? 0 : Math.max(0,n.alpha.value)*(active ? .6 : (l.field===n.p.area ? .13 : .2));
        l.el.classList.toggle('is-active',active);
      });
    }
    function tick(time) {
      frame = 0;
      var dt = lastTime ? Math.min((time-lastTime)/1000,.05) : 1/60;
      lastTime = time;
      var instant = reduced.matches || document.hidden || !inView, moving = false;
      nodes.forEach(function(n) {
        if (!dragging || dragging.node !== n || !dragging.active) {
          moving = advance(n.x,dt,instant)||moving;
          moving = advance(n.y,dt,instant)||moving;
        }
        moving = advance(n.alpha,dt,instant)||moving;
        moving = advance(n.scale,dt,instant)||moving;
        paintNode(n);
      });
      moving = advance(segment,dt,instant)||moving;
      root.querySelector('.rm-segment').style.transform='translate3d('+segment.value.toFixed(2)+'px,0,0)';
      if (dialog.open) {
        moving = advance(panel,dt,reduced.matches||document.hidden)||moving;
        var progress = Math.max(0,Math.min(1,panel.value));
        sheet.style.opacity = progress;
        sheet.style.transform = mobile ? 'translate3d(0,'+(72*(1-progress))+'px,0)' : 'translate3d('+(60*(1-progress))+'px,0,0)';
        dialog.style.setProperty('--rm-sheet-progress', progress);
        if (closing && panel.value < .005) finishClose();
      }
      paintLinks();
      root.dataset.motion = moving || frame ? 'running' : 'idle';
      if (moving && !frame) frame=requestAnimationFrame(tick);
      else lastTime=0;
    }
    function emphasis(id) {
      hover=id;
      var p=projects.find(function(p){return p.id===id;});
      nodes.forEach(function(n) { n.alpha.target=!n.eligible?0:(!p||related(p,n.p)?1:.4); });
      wake();
    }
    function cancelDrag() {
      if (!dragging) return;
      var n=dragging.node;
      if(n.el.hasPointerCapture(dragging.pointer)) n.el.releasePointerCapture(dragging.pointer);
      n.el.classList.remove('is-dragging'); n.scale.target=1; dragging=null; wake();
    }
    function layout() {
      cancelDrag();
      width=canvas.clientWidth; mobile=width<720; root.classList.toggle('rm-mobile',mobile);
      var visible=nodes.filter(function(n){return matches(n.p);}), lane=width/3;
      var papers=visible.filter(function(n){return n.p.kind==='paper';});
      var tools=visible.filter(function(n){return n.p.kind==='tool';});
      nodes.forEach(function(n) {
        var w=mobile?width:Math.min(296,lane-38);
        if(!field && kind==='all' && n.p.kind==='tool') w=(width-36)/4-10;
        if(!field && kind==='tool') w=Math.min(310,(width-72)/2);
        if(mobile) w=width;
        n.w=w; n.el.style.width=w+'px'; n.h=n.el.offsetHeight;
      });
      var cardH=Math.max.apply(null,nodes.map(function(n){return n.h;})), pitch=cardH+16;
      var groupMax=Math.max.apply(null,areas.map(function(a){return papers.filter(function(n){return n.p.area===a.id;}).length;}));
      var baseRows=Math.max.apply(null,areas.map(function(a){return mapped.filter(function(p){return p.kind==='paper'&&p.area===a.id;}).length;}));
      height=mobile?visible.reduce(function(sum,n){return sum+n.h+10;},0):Math.max(440,(baseRows+1)*pitch+58);
      canvas.style.height=height+'px'; svg.setAttribute('viewBox','0 0 '+width+' '+height);
      var nextY=0;
      visible.forEach(function(n,i) {
        var x,y;
        if(mobile) { x=0; y=nextY; nextY+=n.h+10; }
        else if(!field && kind!=='tool' && n.p.kind==='paper') {
          var col=areas.findIndex(function(a){return a.id===n.p.area;});
          var own=papers.filter(function(p){return p.p.area===n.p.area;});
          var row=own.indexOf(n);
          x=col*lane+(lane-n.w)/2+(row%2?8:-8); y=22+row*pitch;
        } else if(!field && kind==='all' && n.p.kind==='tool') {
          var t=tools.indexOf(n); x=18+t*((width-36)/4)+5; y=groupMax*pitch+64;
        } else {
          var columns=kind==='tool'&&!field?2:3, rows=Math.ceil(visible.length/columns);
          var cell=width/columns, r=Math.floor(i/columns);
          x=(i%columns)*cell+(cell-n.w)/2;
          y=Math.max(30,(height-rows*(cardH+28))/2)+r*(cardH+28);
        }
        n.x.target=x; n.y.target=y; n.x.damping=n.y.damping=1;
        if(!ready) { n.x.value=x; n.y.value=y+(reduced.matches?0:14); }
      });
      nodes.forEach(function(n) {
        n.eligible=matches(n.p); n.el.tabIndex=n.eligible?0:-1;
        n.el.setAttribute('aria-hidden',String(!n.eligible));
        n.el.style.pointerEvents=n.eligible?'auto':'none';
        n.alpha.target=n.eligible?1:0; n.scale.target=1;
      });
      var toolLabel=root.querySelector('.rm-tool-heading');
      toolLabel.hidden=mobile||!!field||kind!=='all'; toolLabel.style.top=(groupMax*pitch+37)+'px';
      root.querySelectorAll('[data-kind]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.kind===kind));});
      var chosen=root.querySelector('[data-kind="'+kind+'"]'); segment.target=chosen.offsetLeft-4;
      if(!ready||reduced.matches) segment.value=segment.target;
      root.querySelectorAll('[data-area]').forEach(function(b) {
        b.setAttribute('aria-pressed',String(b.dataset.area===field));
        b.querySelector('.rm-count').textContent=projects.filter(function(p){return (kind==='all'||p.kind===kind)&&member(p,b.dataset.area);}).length;
      });
      root.querySelector('.rm-question').textContent=field?areas.find(function(a){return a.id===field;}).question:tr('Select a field to bring its connections into focus.','点选研究方向，聚焦相关项目与交叉联系。');
      root.querySelector('.rm-status').textContent=tr(visible.length+' projects',visible.length+' 个项目');
      var allVisible=projects.filter(matches);
      projects.forEach(function(p){directory.querySelector('[data-project="'+p.id+'"]').hidden=!matches(p);});
      directory.querySelectorAll('section').forEach(function(s){s.hidden=!Array.from(s.querySelectorAll('li')).some(function(li){return !li.hidden;});});
      directory.querySelector('summary').textContent=kind==='all'&&!field?tr('Browse all '+projects.length+' papers & tools','浏览全部 '+projects.length+' 项研究与工具'):tr('Browse '+allVisible.length+' matching projects','浏览符合条件的 '+allVisible.length+' 个项目');
      ready=true; hover=''; wake();
    }
    function fillDetail(p) {
      selected=p.id;
      root.querySelector('.rm-detail-kind').textContent=tr(p.kind==='paper'?'Research paper':'Software & data',p.kind==='paper'?'研究论文':'工具与数据');
      root.querySelector('.rm-detail-title').textContent=p.title;
      root.querySelector('.rm-detail-venue').textContent=p.venue;
      root.querySelector('.rm-detail-description').textContent=p.description;
      var link=root.querySelector('.rm-detail-link'); link.href=p.url;
      link.textContent=tr(p.kind==='paper'?'Read this paper':'Open this tool',p.kind==='paper'?'查看论文':'打开工具')+' ↗';
      var tags=root.querySelector('.rm-detail-fields'); tags.replaceChildren();
      areas.filter(function(a){return member(p,a.id);}).forEach(function(a){html('span','rm-field-tag rm-'+a.id,tags,a.label);});
      var list=mapped.filter(matches), index=list.findIndex(function(n){return n.id===p.id;});
      root.querySelector('.rm-detail-position').textContent=(index+1)+' / '+list.length;
      nodes.forEach(function(n){n.el.classList.toggle('is-selected',n.p.id===selected);});
      wake();
    }
    function openDetail(p, trigger) {
      fillDetail(p); savedFocus=trigger; closing=false;
      if(!dialog.open) {
        oldOverflow=document.body.style.overflow; document.body.style.overflow='hidden';
        panel.value=0; panel.velocity=0; dialog.showModal();
      }
      panel.target=1; wake();
    }
    function closeDetail() { closing=true; panel.target=0; wake(); }
    function finishClose() {
      closing=false; dialog.close(); document.body.style.overflow=oldOverflow;
      if(savedFocus&&savedFocus.isConnected) savedFocus.focus({preventScroll:true});
      emphasis('');
    }
    function stepDetail(direction) {
      var list=mapped.filter(matches), index=list.findIndex(function(p){return p.id===selected;});
      if(list.length) fillDetail(list[(index+direction+list.length)%list.length]);
    }
    function rubber(value,min,max) {
      var edge=value<min?min:value>max?max:value, over=value-edge;
      return edge+over*140/(140+Math.abs(over));
    }
    mapped.forEach(function(p) {
      var button=html('button','rm-project rm-'+p.area,canvas); button.type='button'; button.dataset.id=p.id;
      button.setAttribute('aria-label',p.label+'. '+tr('Open details','查看详情'));
      button.setAttribute('aria-haspopup','dialog');
      var body=html('span','rm-node-body',button);
      html('span','rm-node-title',body,p.label);
      var meta=html('span','rm-node-meta',body);
      html('span','rm-node-kind',meta,tr(p.kind==='paper'?'Paper':'Tool',p.kind==='paper'?'论文':'工具'));
      html('span','rm-node-tags',meta,p.tags.filter(function(t){return ['Media','Labor','GenAI','Metascience'].indexOf(t)!==-1;}).join(' + '));
      html('span','rm-node-arrow',body,'→').setAttribute('aria-hidden','true');
      var n={p:p,el:button,body:body,x:axis(0),y:axis(0),alpha:axis(0),scale:axis(1),eligible:true,w:0,h:0}; nodes.push(n);
      [p.area].concat(p.also).forEach(function(f) {
        var path=document.createElementNS(ns,'path'); path.setAttribute('class','rm-connection rm-'+f); path.dataset.project=p.id; path.dataset.field=f;
        if(f!==p.area) path.setAttribute('stroke-dasharray','3 5');
        svg.appendChild(path); links.push({el:path,node:n,field:f});
      });
      var suppressClick=false;
      button.addEventListener('click',function(e){if(suppressClick){suppressClick=false;e.preventDefault();return;} openDetail(p,button);});
      button.addEventListener('pointerenter',function(e){if(e.pointerType!=='touch'&&!dragging)emphasis(p.id);});
      button.addEventListener('pointerleave',function(){if(!dragging)emphasis('');});
      button.addEventListener('focus',function(){emphasis(p.id);});
      button.addEventListener('blur',function(){if(!dragging)emphasis('');});
      button.addEventListener('pointerdown',function(e) {
        if(e.button!==0||!n.eligible)return;
        n.scale.value=reduced.matches?1:.98; n.scale.target=n.scale.value; wake();
        if(mobile||e.pointerType==='touch')return;
        suppressClick=false;
        dragging={node:n,pointer:e.pointerId,clientX:e.clientX,clientY:e.clientY,startX:n.x.value,startY:n.y.value,active:false,history:[{x:n.x.value,y:n.y.value,t:e.timeStamp}]};
        button.setPointerCapture(e.pointerId);
      });
      button.addEventListener('pointermove',function(e) {
        if(!dragging||dragging.node!==n||dragging.pointer!==e.pointerId)return;
        var d=dragging, dx=e.clientX-d.clientX, dy=e.clientY-d.clientY;
        if(!d.active&&Math.hypot(dx,dy)<8)return;
        d.active=true; button.classList.add('is-dragging'); n.scale.target=reduced.matches?1:1.025;
        n.x.value=rubber(d.startX+dx,0,width-n.w); n.y.value=rubber(d.startY+dy,0,height-n.h);
        d.history.push({x:n.x.value,y:n.y.value,t:e.timeStamp}); d.history=d.history.filter(function(h){return e.timeStamp-h.t<90;});
        e.preventDefault(); wake();
      });
      function release(e,cancelled) {
        n.scale.target=1;
        if(!dragging||dragging.node!==n) {wake();return;}
        var d=dragging; dragging=null; button.classList.remove('is-dragging');
        if(button.hasPointerCapture(e.pointerId))button.releasePointerCapture(e.pointerId);
        if(d.active) {
          suppressClick=true; setTimeout(function(){suppressClick=false;},0);
          var first=d.history[0], last=d.history[d.history.length-1];
          var fresh=first&&last&&last.t>first.t&&e.timeStamp-last.t<100&&!cancelled;
          n.x.velocity=fresh?(last.x-first.x)/((last.t-first.t)/1000):0;
          n.y.velocity=fresh?(last.y-first.y)/((last.t-first.t)/1000):0;
          n.x.damping=n.y.damping=.82; n.x.response=n.y.response=.4;
        }
        emphasis(''); wake();
      }
      button.addEventListener('pointerup',function(e){release(e,false);});
      button.addEventListener('pointercancel',function(e){release(e,true);});
      button.addEventListener('lostpointercapture',function(e){if(dragging&&dragging.node===n)release(e,true);});
      button.addEventListener('keydown',function(e) {
        if(e.key==='Escape'){field='';kind='all';layout();return;}
        var dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}, d=dirs[e.key];
        if(!d)return;
        var choices=nodes.filter(function(other){return other!==n&&other.eligible;}).map(function(other){
          var dx=other.x.target-n.x.target,dy=other.y.target-n.y.target;
          return {node:other,forward:dx*d[0]+dy*d[1],side:Math.abs(dx*d[1]-dy*d[0])};
        }).filter(function(c){return c.forward>8;}).sort(function(a,b){return a.forward+a.side*3-b.forward-b.side*3;});
        if(choices.length){e.preventDefault();choices[0].node.el.focus();}
      });
    });
    root.querySelectorAll('[data-area]').forEach(function(b){b.addEventListener('click',function(){field=field===b.dataset.area?'':b.dataset.area;layout();});});
    root.querySelectorAll('[data-kind]').forEach(function(b){b.addEventListener('click',function(){kind=b.dataset.kind;layout();});});
    root.querySelector('.rm-reset').addEventListener('click',function(){kind='all';field='';selected='';nodes.forEach(function(n){n.el.classList.remove('is-selected');});layout();});
    root.querySelector('.rm-close').addEventListener('click',closeDetail);
    root.querySelector('.rm-next').addEventListener('click',function(){stepDetail(1);});
    root.querySelector('.rm-previous').addEventListener('click',function(){stepDetail(-1);});
    dialog.addEventListener('cancel',function(e){e.preventDefault();closeDetail();});
    dialog.addEventListener('keydown',function(e) {
      if(e.key!=='Tab')return;
      var controls=Array.from(dialog.querySelectorAll('button:not([disabled]),a[href]'));
      var first=controls[0],last=controls[controls.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    });
    dialog.addEventListener('click',function(e){if(e.target===dialog)closeDetail();});
    reduced.addEventListener('change',function(){cancelDrag();wake();});
    document.addEventListener('visibilitychange',wake);
    root.querySelector('.rm-explorer').hidden=false; directory.open=false; layout();
    var resize=new ResizeObserver(function(){
      if(Math.abs(canvas.clientWidth-width)>1||nodes.some(function(n){return Math.abs(n.el.offsetHeight-n.h)>1;}))layout();
    });
    resize.observe(canvas); nodes.forEach(function(n){resize.observe(n.el);});
    if(document.fonts)document.fonts.ready.then(layout);
    if('IntersectionObserver' in window)new IntersectionObserver(function(entries){inView=entries[0].isIntersecting;wake();},{rootMargin:'160px'}).observe(root);
  });
}());
