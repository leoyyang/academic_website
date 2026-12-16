(function () {
  'use strict';

  // Positions are design coordinates. The shape and colour of a point, and
  // its links, always come from the publication metadata and editorial data.
  // The second pair keeps hit targets apart on narrow screens.
  const positions = {
    media_factions:             [110, 113,  34, 106],
    mining_disaster:            [218,  87, 109,  94],
    gaslighting:                [145, 209,  38, 177],
    building_wall:              [248, 182, 118, 161],
    prostitution:               [750,  85, 242,  92],
    biting_hand:                [857, 101, 319,  99],
    robot_emission:             [902, 185, 329, 175],
    job_ads_pulse:              [752, 178, 229, 161],
    tracker:                    [824, 243, 290, 231],
    gazetteer:                  [370, 219,  55, 271],
    interpretable_text:         [469, 147, 139, 240],
    ai_loan:                    [599, 202, 215, 275],
    ai_reproducibility:         [483, 253, 142, 320],
    reproai:                    [403, 294,  61, 369],
    replication_certification:  [559, 324, 204, 393],
    certify:                    [640, 269, 287, 331]
  };
  const headings = {
    Media: [175, 26, 70, 26],
    Labor: [805, 26, 282, 26],
    GenAI: [487, 384, 183, 458]
  };
  const nameSpace = 'http://www.w3.org/2000/svg';
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  function svgEl(parent, tag, attrs) {
    const item = document.createElementNS(nameSpace, tag);
    Object.entries(attrs).forEach(([k, v]) => item.setAttribute(k, v));
    parent.appendChild(item);
    return item;
  }
  const axis = value => ({value, target: value, velocity: 0});
  // Analytic critically damped spring. Retargeting keeps current velocity.
  function step(s, dt, snap) {
    const dx = s.value - s.target;
    if (snap || (Math.abs(dx) < .005 && Math.abs(s.velocity) < .04)) {
      s.value = s.target;
      s.velocity = 0;
      return false;
    }
    const w = 22, decay = Math.exp(-w * dt), drift = (s.velocity + w * dx) * dt;
    s.value = s.target + (dx + drift) * decay;
    s.velocity = (s.velocity - w * drift) * decay;
    return true;
  }

  function mount(root) {
    const $ = key => root.querySelector(key);
    const data = JSON.parse($('.rm-data').textContent);
    const projects = data.projects.filter(p => p.area);
    if (projects.some(p => !positions[p.id])) return; // Keep the HTML directory.
    const lang = root.dataset.lang;
    const tr = (en, zh) => lang === 'zh' ? zh : en;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const canvas = $('.rm-canvas'), detail = $('.rm-detail');
    const svg = svgEl(canvas, 'svg', {role: 'group', 'aria-label': tr('Explore related research', '探索相关研究')});
    const under = svgEl(svg, 'g', {'aria-hidden': true, class: 'rm-links'});
    const layer = svgEl(svg, 'g', {class: 'rm-points'});
    const tags = svgEl(svg, 'g', {class: 'rm-tags'});
    const nodes = new Map(), fields = new Map();
    const incident = (edge, n) => edge.a === n || edge.b === n;
    const has = (n, tag) => n.p.area === tag || n.p.also.includes(tag);
    let width, height, compact, inside = true, frame = 0, last = 0;
    let over = null, focus = null, selected = null, pointer = null, drag = null;
    let ignoreClick = false, previousKey = '';
    const current = () => over || focus || selected;
    const activeNode = () => current()?.p ? current() : null;
    const activeTag = () => current()?.tag || activeNode()?.p.area;
    const announce = $('.rm-readout');
    const marks = [];
    function wake() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function bind(target) {
      const el = target.el;
      el.addEventListener('pointerenter', e => {
        if (e.pointerType !== 'touch' && !drag) {
          over = target;
          refresh();
        }
      });
      el.addEventListener('pointerleave', () => {
        if (!drag && over === target) { over = null; refresh(); }
      });
      el.addEventListener('focus', () => {
        if (el.matches(':focus-visible')) { focus = target; refresh(); }
      });
      el.addEventListener('blur', () => {
        if (focus === target) { focus = null; refresh(); }
      });
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!e.repeat) choose(target, true);
        }
        if (e.key.startsWith('Arrow')) {
          const horizontal = /Left|Right/.test(e.key);
          const sign = /Up|Left/.test(e.key) ? -1 : 1;
          let best, cost = Infinity;
          marks.forEach(m => {
            const dx = m.bx - target.bx, dy = m.by - target.by;
            const along = sign * (horizontal ? dx : dy);
            const score = Math.hypot(dx, dy) + 1.5 * Math.abs(horizontal ? dy : dx);
            if (along > 0 && score < cost) { best = m; cost = score; }
          });
          e.preventDefault();
          over = null;
          if (best) best.el.focus({preventScroll: true});
        }
      });
      marks.push(target);
    }
    data.areas.forEach(({id}) => {
      const el = svgEl(tags, 'g', {class: 'rm-tag rm-' + id, tabindex: 0, role: 'button',
        'aria-label': id, 'aria-pressed': false});
      svgEl(el, 'rect', {x: -50, y: -25, width: 100, height: 50, class: 'rm-hit'});
      svgEl(el, 'text', {'text-anchor': 'middle', y: 9}).textContent = id;
      const field = {tag: id, el};
      fields.set(id, field);
      bind(field);
    });
    projects.forEach(p => {
      const el = svgEl(layer, 'g', {class: 'rm-node rm-' + p.area, tabindex: 0, role: 'button',
        'aria-label': p.title + ', ' + [p.area].concat(p.also).join(' + '),
        'aria-expanded': false, 'aria-controls': 'rm-details', 'data-id': p.id});
      const hit = svgEl(el, 'circle', {class: 'rm-hit'});
      const glyph = svgEl(el, 'g', {class: 'rm-glyph'});
      if (p.kind === 'tool') {
        svgEl(glyph, 'path', {class: 'rm-mark', d: 'M0 -11.8 L11.8 0 0 11.8 -11.8 0 Z'});
      } else {
        svgEl(glyph, 'circle', {class: 'rm-mark' + (p.published ? ' rm-solid' : ''), r: 10});
      }
      if (p.also.length) svgEl(glyph, 'path', {d:'M-12 8 A14.4 14.4 0 0 0 12 8', class: 'rm-also rm-' + p.also[0]});
      const label = document.createElement('span');
      label.className = 'rm-label rm-' + p.area;
      label.textContent = p.short;
      label.setAttribute('aria-hidden', 'true');
      canvas.appendChild(label);
      const n = {el, hit, glyph, p, label, links: new Map(), x: axis(0), y: axis(0), r: axis(1)};
      nodes.set(p.id, n);
      bind(n);
      draggable(n);
    });
    const edges = data.connections.map(c => {
      const a = nodes.get(c.from), b = nodes.get(c.to);
      const cross = a.p.area !== b.p.area;
      const path = svgEl(under, 'path', {class: 'rm-edge ' + (cross ? 'rm-between' : 'rm-within rm-'+a.p.area),
        'data-from': c.from, 'data-to': c.to, 'pathLength': 1});
      const e = {a, b, cross, path, note: c[lang]};
      a.links.set(b, e);
      b.links.set(a, e);
      return e;
    });
    function layout() {
      compact = root.clientWidth < 660;
      width = compact ? 360 : 1000;
      height = compact ? 490 : 405;
      root.classList.toggle('rm-mobile', compact);
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      const scale = canvas.clientWidth / width;
      const offset = compact ? 2 : 0;
      marks.forEach(n => {
        const pos = n.p ? positions[n.p.id] : headings[n.tag];
        n.bx = pos[offset]; n.by = pos[offset+1];
        if (n.p) {
          n.x = axis(n.bx); n.y = axis(n.by);
          n.hit.setAttribute('r', Math.min(32, Math.max(22, 22 / scale)));
        } else {
          n.el.setAttribute('transform', 'translate(' + n.bx + ' ' + n.by + ')');
        }
      });
      // Cache samples only when the underlying layout changes.
      edges.forEach(e => e.path.setAttribute('d',curve(e)));
      edges.forEach(e => {
        e.samples = [];
        if (compact) return;
        const length = e.path.getTotalLength();
        for (let d=0; d<length; d+=9) e.samples.push(e.path.getPointAtLength(d));
      });
      previousKey = '';
      refresh();
    }
    // A family of arches leaves the middle of the drawing open. Every
    // visible curve starts and ends at the actual projects, even during drag.
    // Control offsets for the longer spans, relative to the two endpoints.
    // Route them clear of the intervening nodes in each layout.
    const routes = {
      'media_factions/prostitution':   [[117,-146,-159,-96], [36,-75,-54,-62]],
      'mining_disaster/gazetteer':      [[69,40,-53,-17],     [-40,38,-5,-43]],
      'biting_hand/tracker':           [[-19,47,16,-57],     [-22,37,-18,-39]],
      'mining_disaster/prostitution':  [[142,-82,-148,-72],  [32,-51,-28,-46]],
      'building_wall/prostitution':    [[112,-122,-168,-46], [32,-77,-43,-20]],
      'building_wall/biting_hand':     [[142,-111,-166,-114], [50,-76,-49,-99]],
      'building_wall/ai_loan':         [[123,5,-114,-20],     [35,45,-21,-56]],
      'media_factions/gazetteer':      [[21,88,-85,19],       [-36,56,-36,-42]],
      'gaslighting/ai_loan':           [[120,165,-64,-55],     [27,109,-47,51]],
      'job_ads_pulse/gazetteer':       [[-105,-108,85,-164],  [-67,2,34,-79]],
      'robot_emission/ai_loan':        [[-43,158,95,90],      [-1,94,54,3]]
    };
    function curve(e) {
      const x=e.a.x.value, y=e.a.y.value, u=e.b.x.value, v=e.b.y.value;
      const dx=u-x, dy=v-y;
      const start = 'M'+x+','+y, end = ' '+u+','+v;
      const forward = routes[e.a.p.id+'/'+e.b.p.id];
      const reverse = routes[e.b.p.id+'/'+e.a.p.id];
      if (forward || reverse) {
        const points = (forward || reverse)[compact ? 1 : 0];
        const [a,b,c,d] = forward ? points : points.slice(2).concat(points.slice(0,2));
        return start+' C'+(x+a)+','+(y+b)+' '+(u+c)+','+(v+d)+end;
      }
      const bend = (dx > 0 ? 1 : -1) * (dy > 0 ? 1 : -1) * (e.cross ? .19 : .095);
      return start+' Q'+((x+u)/2 - bend*dy)+','+((y+v)/2 + bend*dx)+end;
    }

    function draw(time) {
      frame = 0;
      const dt = last ? Math.min(.05, (time-last)/1000) : 1/60;
      const snap = reduced.matches || document.hidden || !inside;
      let moving = false;
      nodes.forEach(n => {
        if (!drag || drag.node !== n || !drag.moved) {
          moving = step(n.x, dt, snap) || moving;
          moving = step(n.y, dt, snap) || moving;
        }
        moving = step(n.r, dt, snap) || moving;
        n.el.setAttribute('transform', 'translate('+n.x.value+' '+n.y.value+')');
        n.glyph.setAttribute('transform', 'scale('+n.r.value+')');
        if (n.place) {
          const dx = (n.x.value-n.bx)*n.place.scale;
          const dy = (n.y.value-n.by)*n.place.scale;
          n.label.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        }
      });
      edges.forEach(e => e.path.setAttribute('d', curve(e)));
      last = moving ? time : 0;
      if (moving) wake();
    }
    function targets() {
      const main = activeNode(), field = activeTag();
      nodes.forEach(n => {
        const paired = selected?.p && selected.links.has(main);
        const related = paired ? n === selected : main && main.links.has(n);
        let x = n.bx, y = n.by;
        if (main && main !== n) {
          const dx = x-main.bx, dy = y-main.by, d = Math.hypot(dx,dy) || 1;
          const push = Math.max(0, 1-d/(compact ? 120 : 185)) * (compact ? 9 : 19);
          x += dx / d * push; y += dy / d * push;
        } else if (!main && pointer && !field && !compact) {
          const dx = x-pointer.x, dy = y-pointer.y, d = Math.hypot(dx,dy) || 1;
          const push = Math.max(0, 1-d/110) * Math.min(8, d/6);
          x += dx / d * push; y += dy / d * push;
        }
        n.x.target = reduced.matches ? n.bx : x;
        n.y.target = reduced.matches ? n.by : y;
        n.r.target = main === n ? 1.48 : related ? 1.17 : (!main && has(n, field) ? 1.13 : 1);
      });
      wake();
    }

    // Place just the local neighbourhood's short names, checking the rendered
    // font metrics against tag names, points, and earlier names. A phone has
    // room for one caption and the related links below the plot.
    function labelAround(main) {
      nodes.forEach(n => { n.place = null; n.label.classList.remove('is-visible','is-main'); });
      if (!main || drag?.moved || compact) return;
      const scale = canvas.clientWidth/width;
      const blocks = marks.map(m => {
        const r = (m.p ? m === main ? 20 : 15 : 46) * scale;
        const h = m.p ? r : 20 * scale;
        return [m.bx*scale-r, m.by*scale-h, m.bx*scale+r, m.by*scale+h];
      });
      const candidates = [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]];
      const pair = selected?.p && selected.links.get(main);
      const list = pair ? [main,selected] : [main, ...main.links.keys()];
      const samples = (pair ? [pair] : [...main.links.values()]).flatMap(e => e.samples);
      const sizes = list.map(n => {
        n.label.classList.toggle('is-main',n === main);
        return n;
      }).map(n => [n.label.offsetWidth,n.label.offsetHeight]);
      for (const n of list) {
        const primary = n === main;
        const [w,h] = sizes.shift();
        const gap = (primary ? 24 : 21)*scale;
        let best, score = Infinity;
        for (const [a,b] of candidates) {
          const left = clamp(n.bx*scale + a*(gap+w/2)-w/2, 0, canvas.clientWidth-w);
          const top = clamp(n.by*scale + b*(gap+h/2)-h/2, 0, height*scale-h);
          const box = [left,top,left+w,top+h];
          const overlap = blocks.some(r => r[0]<box[2]+2 && r[1]<box[3]+2 && r[2]>left-2 && r[3]>top-2);
          if (overlap) continue;
          let cost = Math.abs(a)*2 + Math.abs(b) + (b===1 ? .5 : 0) + (a*(n.bx-width/2)<0 ? 1 : 0);
          for (const pt of samples) {
            if (pt.x*scale>left-6 && pt.x*scale<left+w+6 && pt.y*scale>top-6 && pt.y*scale<top+h+6) cost += 5;
          }
          if (cost < score) { best=box; score=cost; }
        }
        if (!best) continue;
        blocks.push(best);
        n.label.style.left = best[0]+'px';
        n.label.style.top = best[1]+'px';
        n.place = {scale};
        n.label.classList.add('is-visible');
      }
    }
    function refresh() {
      const n = activeNode(), field = activeTag();
      const key = [n?.p.id,field,selected?.p?.id,selected?.tag,!!drag?.moved].join('|');
      if (key === previousKey) return;
      previousKey = key;
      const pair = selected?.p && n ? selected.links.get(n) : null;
      const highlighted = new Set();
      const direct = new Set();
      if (field) {
        nodes.forEach(q => { if (has(q,field) || n?.p.also.some(tag => has(q,tag))) highlighted.add(q); });
        if (n) {
          if (pair) direct.add(selected);
          else n.links.forEach((edge,q) => direct.add(q));
          direct.add(n);
        } else {
          edges.forEach(e => {
            if (highlighted.has(e.a)) direct.add(e.b);
            if (highlighted.has(e.b)) direct.add(e.a);
          });
        }
      }
      nodes.forEach(q => {
        q.el.classList.toggle('is-dim', !!field && !highlighted.has(q) && !direct.has(q));
        q.el.classList.toggle('is-local', !!n && highlighted.has(q) && !direct.has(q));
        q.el.classList.toggle('is-main', n === q);
        q.el.setAttribute('aria-expanded', String(q === selected));
      });
      fields.forEach(f => {
        f.el.setAttribute('aria-pressed',String(selected === f));
        f.el.classList.toggle('is-current', field === f.tag || !!n?.p.also.includes(f.tag));
        f.el.classList.toggle('is-dim', !!field && ![...direct,...highlighted].some(q => q.p.area === f.tag));
      });
      edges.forEach(e => {
        const strong = pair ? e === pair : n ? incident(e,n) : !!field && (highlighted.has(e.a) || highlighted.has(e.b));
        const local = !!n && highlighted.has(e.a) && highlighted.has(e.b);
        e.path.style.color = strong ? 'var(--rm-'+field+')' : '';
        e.path.classList.toggle('is-dim', !!field && !strong && !local);
        e.path.classList.toggle('is-local', local && !strong);
        e.path.classList.toggle('is-active', strong);
      });
      $('.rm-help').hidden = !!field;
      announce.hidden = !field;
      if (pair) announce.textContent = selected.p.short+' ↔ '+n.p.short+' · '+pair.note;
      else if (n) announce.textContent = n.p.label+' · '+[n.p.area,...n.p.also].join(' + ');
      else if (field) announce.textContent = field + ' · ' + highlighted.size + tr(' works',' 项研究与工具');
      labelAround(n);
      targets();
    }
    function choose(target, keyboard) {
      const old = selected;
      selected = old === target ? null : target;
      over = null; focus = null; pointer = null;
      detail.hidden = !selected?.p;
      if (selected?.p) {
        const p = selected.p;
        $('.rm-meta').textContent = [p.area,...p.also].join(' + ') + ' · ' + p.venue;
        const link = $('.rm-link');
        link.href = p.url;
        link.textContent = p.title + ' ↗';
        $('.rm-description').textContent = p.description;
        const list = $('.rm-related ul');
        list.replaceChildren();
        const neighbors = [...selected.links.keys()].sort((a,b) =>
          Number(a.p.area === p.area) - Number(b.p.area === p.area));
        neighbors.forEach(q => {
          const item = document.createElement('li');
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'rm-' + q.p.area;
          button.dataset.project = q.p.id;
          const name = document.createElement('strong');
          name.textContent = q.p.label;
          const note = document.createElement('span');
          note.textContent = selected.links.get(q).note;
          button.append(name,note);
          button.addEventListener('click', e => {
            choose(q, e.detail === 0);
            if (canvas.getBoundingClientRect().bottom < innerHeight*.28) {
              canvas.scrollIntoView({block:'center',behavior:reduced.matches ? 'instant' : 'smooth'});
            }
          });
          item.appendChild(button);
          list.appendChild(item);
        });
        if (keyboard) link.focus({preventScroll:true});
      }
      if (keyboard && !selected && old) old.el.focus({preventScroll:true});
      refresh();
    }
    function coords(e) {
      return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    }
    function draggable(n) {
      const el = n.el;
      el.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.pointerType === 'touch' || reduced.matches) return;
        drag = {node:n, start:coords(e), x:n.x.value, y:n.y.value, moved:false, id:e.pointerId};
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', e => {
        if (!drag || drag.node !== n || e.pointerId !== drag.id) return;
        const d = drag, pt = coords(e), dx = pt.x-d.start.x, dy = pt.y-d.start.y;
        if (!d.moved && Math.hypot(dx,dy)<6) return;
        d.moved = true;
        const x = clamp(d.x+dx, 20, width-20), y = clamp(d.y+dy, 20, height-20);
        const dt = Math.max(.008, (e.timeStamp-(d.time || 0))/1000);
        n.x.velocity = clamp((x-n.x.value)/dt,-700,700);
        n.y.velocity = clamp((y-n.y.value)/dt,-700,700);
        n.x.value=x; n.y.value=y; d.time=e.timeStamp;
        over=n; refresh(); wake();
      });
      function release(e) {
        if (drag?.node !== n || e.pointerId !== drag.id) return;
        if (drag.moved) {
          ignoreClick = e.type === 'pointerup';
          if (e.timeStamp-drag.time>90) n.x.velocity = n.y.velocity = 0;
          over = null; pointer = null;
        }
        drag = null;
        refresh(); wake();
      }
      ['pointerup','pointercancel','lostpointercapture'].forEach(type => el.addEventListener(type,release));
    }
    svg.addEventListener('pointerdown', () => { ignoreClick=false; },true);
    svg.addEventListener('pointermove',e => {
      if (drag || reduced.matches || compact || e.pointerType === 'touch' || current()) return;
      pointer=coords(e);
      targets();
    });
    svg.addEventListener('pointerleave',() => {
      if (drag) return;
      over = null; pointer = null;
      refresh(); targets();
    });
    svg.addEventListener('click',e => {
      if (ignoreClick) { ignoreClick = false; return; }
      const field = e.target.closest('.rm-tag');
      if (field) return choose(fields.get(field.getAttribute('aria-label')),false);
      const el = e.target.closest('.rm-node');
      let near = el ? nodes.get(el.dataset.id) : null;
      if (!near || compact) {
        const p=coords(e);
        let best=Math.max(22, 22*width/canvas.clientWidth);
        nodes.forEach(q => {
          const distance=Math.hypot(p.x-q.x.value,p.y-q.y.value);
          if (distance<best) { near=q; best=distance; }
        });
      }
      choose(near,false);
    });
    $('.rm-close').addEventListener('click', e => choose(null,e.detail===0));
    document.addEventListener('keydown',e => {
      if (e.key==='Escape' && selected) choose(null, root.contains(document.activeElement));
    });
    document.addEventListener('click',e => {
      if (selected && !e.composedPath().includes(root)) choose(null,false);
    });
    reduced.addEventListener('change',targets);
    document.addEventListener('visibilitychange',wake);
    $('.rm-visual').hidden=false;
    $('.rm-legend').hidden=false;
    $('.rm-directory').open=false;
    layout();
    let lastWidth=root.clientWidth;
    new ResizeObserver(() => {
      if (lastWidth !== root.clientWidth && root.clientWidth) {
        lastWidth=root.clientWidth;
        layout();
      }
    }).observe(root);
    if ('IntersectionObserver' in window) new IntersectionObserver(entries => {
      inside=entries[0].isIntersecting; wake();
    }).observe(canvas);
    document.fonts?.ready.then(() => labelAround(activeNode()));
  }
  document.querySelectorAll('[data-research-map]').forEach(mount);
}());
