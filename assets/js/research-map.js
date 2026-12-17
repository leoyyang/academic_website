(function () {
  'use strict';

  // Positions are design coordinates. The shape and colour of a point, and
  // its links, always come from the publication metadata and editorial data.
  // The second pair keeps hit targets apart on narrow screens.
  const positions = {
    media_factions:             [ 86,  84,  31,  71],
    mining_disaster:            [209,  61, 111,  58],
    gaslighting:                [133, 151,  44, 132],
    building_wall:              [251, 124, 132, 114],
    prostitution:               [746,  60, 239,  58],
    biting_hand:                [867,  76, 315,  66],
    robot_emission:             [919, 140, 335, 127],
    job_ads_pulse:              [752, 124, 216, 116],
    tracker:                    [825, 175, 279, 158],
    gazetteer:                  [367, 140,  61, 194],
    interpretable_text:         [470,  93, 140, 174],
    ai_loan:                    [602, 126, 214, 185],
    ai_reproducibility:         [479, 159, 118, 232],
    reproai:                    [365, 201,  45, 260],
    replication_certification:  [565, 207, 220, 254],
    certify:                    [656, 177, 308, 221]
  };
  const headings = {
    Media: [126, 23,  59,  18],
    Labor: [864, 23, 301,  18],
    GenAI: [466, 225, 167, 301]
  };
  // One contour per primary tag in each layout. Keep the tag names in the
  // surrounding whitespace and leave room for the points to move inside.
  const contours = {
    Media: [
      'M42 94 C42 37 124 59 196 39 S290 78 290 118 S205 186 134 186 C83 186 42 142 42 94Z',
      'M5 84 C5 40 60 43 104 36 S160 69 160 101 S92 156 45 156 C18 156 5 123 5 84Z'
    ],
    Labor: [
      'M705 82 C705 41 727 21 779 34 C814 43 827 47 858 49 C913 53 959 86 959 138 C959 181 882 212 826 212 S705 148 705 82Z',
      'M189 106 C189 66 209 30 246 34 S360 41 360 108 C360 149 310 183 278 183 S189 145 189 106Z'
    ],
    GenAI: [
      'M320 172 C320 112 410 54 477 54 S699 106 699 171 C699 214 620 241 577 241 C518 241 535 189 466 189 S417 235 359 235 C330 235 320 205 320 172Z',
      'M19 245 C19 172 89 150 141 150 C210 150 225 179 270 189 C360 209 348 247 293 261 C233 277 194 281 146 276 C86 270 19 314 19 245Z'
    ]
  };
  const nameSpace = 'http://www.w3.org/2000/svg';
  const paperRadius = 10, toolRadius = 11.8, markStroke = 2.5;
  const arcStroke = 2.8, arcGap = 2.5;
  // The diamond's 90° miter extends farther than the round mark's stroke.
  // Measure from the painted edge, keeping the gap fixed as each mark scales.
  function positionArc(n) {
    const outer = n.p.kind === 'tool' ? toolRadius + markStroke / Math.SQRT2 : paperRadius + markStroke / 2;
    const radius = outer + arcStroke / 2 + arcGap / n.r.value;
    const x = 12, y = Math.sqrt(radius * radius - x * x);
    n.arc.setAttribute('d', 'M-'+x+' '+y+' A'+radius+' '+radius+' 0 0 0 '+x+' '+y);
  }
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
    const backgrounds = svgEl(svg, 'g', {'aria-hidden': true, class: 'rm-backgrounds'});
    const under = svgEl(svg, 'g', {'aria-hidden': true, class: 'rm-links'});
    const layer = svgEl(svg, 'g', {class: 'rm-points'});
    const tags = svgEl(svg, 'g', {class: 'rm-tags'});
    const nodes = new Map(), fields = new Map();
    const incident = (edge, n) => edge.a === n || edge.b === n;
    const has = (n, tag) => n.p.area === tag || n.p.also.includes(tag);
    let width, height, compact, inside = !('IntersectionObserver' in window), frame = 0, last = 0;
    let over = null, focus = null, selected = null, pointer = null, drag = null;
    let ignoreClick = false, previousKey = '';
    let preview = null;
    const manual = () => over || focus || selected;
    const current = () => manual() || preview;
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
      const region = svgEl(backgrounds, 'path', {class: 'rm-region rm-' + id});
      const el = svgEl(tags, 'g', {class: 'rm-tag rm-' + id, tabindex: 0, role: 'button',
        'aria-label': id, 'aria-pressed': false});
      svgEl(el, 'rect', {x: -50, y: -25, width: 100, height: 50, class: 'rm-hit'});
      svgEl(el, 'text', {'text-anchor': 'middle', y: 9}).textContent = id;
      const field = {tag: id, el, region, scale: axis(1)};
      fields.set(id, field);
      bind(field);
    });
    projects.forEach(p => {
      const el = svgEl(layer, 'g', {class: 'rm-node rm-' + p.area, tabindex: 0, role: 'button',
        'aria-label': p.title + ', ' + [p.area].concat(p.also).join(' + '),
        'aria-expanded': false, 'aria-controls': 'rm-details', 'data-id': p.id});
      const hit = svgEl(el, 'circle', {class: 'rm-hit'});
      const glyph = svgEl(el, 'g', {class: 'rm-glyph'});
      const mark = {'stroke-width': markStroke, class: 'rm-mark'};
      if (p.kind === 'tool') {
        const r = toolRadius;
        svgEl(glyph, 'path', {...mark, d: 'M0 -'+r+' L'+r+' 0 0 '+r+' -'+r+' 0 Z'});
      } else {
        if (p.published) mark.class += ' rm-solid';
        svgEl(glyph, 'circle', {...mark, r: paperRadius});
      }
      const arc = p.also.length ? svgEl(glyph, 'path', {'stroke-width': arcStroke, class: 'rm-also rm-' + p.also[0]}) : null;
      const label = document.createElement('span');
      label.className = 'rm-label rm-' + p.area;
      label.textContent = p.short;
      label.setAttribute('aria-hidden', 'true');
      canvas.appendChild(label);
      const n = {el, hit, glyph, arc, p, label, links: new Map(), x: axis(0), y: axis(0), r: axis(1)};
      nodes.set(p.id, n);
      bind(n);
      draggable(n);
    });
    const edges = data.connections.map(c => {
      const a = nodes.get(c.from), b = nodes.get(c.to);
      const cross = a.p.area !== b.p.area;
      const path = svgEl(under, 'path', {class: 'rm-edge ' + (cross ? 'rm-between' : 'rm-within rm-'+a.p.area),
        'data-from': c.from, 'data-to': c.to});
      const e = {a, b, cross, path, note: c[lang]};
      a.links.set(b, e);
      b.links.set(a, e);
      return e;
    });
    // Supply an idle hover target to the same renderer used by the pointer.
    // Only explicit selections open details or take keyboard focus.
    const tour = (data.tour || []).map(id => nodes.get(id)).filter(n => n?.links.size);
    const motion = $('.rm-motion');
    let next = 0, timer = 0, paused = false;
    function canPreview() {
      return tour.length && inside && !document.hidden && !reduced.matches &&
        !paused && !manual() && !drag;
    }
    function refresh(delay = 1800) {
      clearTimeout(timer);
      preview = null;
      render();
      if (!canPreview()) return;
      timer = setTimeout(() => {
        if (!canPreview()) return;
        preview = tour[next];
        next = (next + 1) % tour.length;
        render();
        timer = setTimeout(() => refresh(650), 3500);
      }, delay);
    }
    function updateMotion() {
      motion.hidden = !tour.length || reduced.matches;
      motion.classList.toggle('is-paused', paused);
      const text = paused ? tr('Play connection highlights','播放关联动效') : tr('Pause connection highlights','暂停关联动效');
      motion.setAttribute('aria-label',text);
      motion.title = text;
      refresh(350);
      targets();
    }
    motion.addEventListener('click', () => { paused = !paused; updateMotion(); });
    function samplePath(path) {
      const points = [], length = path.getTotalLength();
      for (let d=0; d<length; d+=5) points.push(path.getPointAtLength(d));
      return points;
    }
    let boundaries = [];
    function layout() {
      compact = root.clientWidth < 660;
      width = compact ? 360 : 1000;
      height = compact ? 322 : 248;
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
          n.region.setAttribute('d', contours[n.tag][compact ? 1 : 0]);
          n.el.setAttribute('transform', 'translate(' + n.bx + ' ' + n.by + ')');
        }
      });
      // Cache samples only when the underlying layout changes.
      edges.forEach(e => e.path.setAttribute('d',curve(e)));
      edges.forEach(e => { e.samples = compact ? [] : samplePath(e.path); });
      boundaries = compact ? [] : [...fields.values()].flatMap(f => samplePath(f.region));
      previousKey = '';
      refresh();
    }
    // Endpoints follow the nodes during hover and drag.
    function curve(e) {
      const x=e.a.x.value, y=e.a.y.value, u=e.b.x.value, v=e.b.y.value;
      const dx=u-x, dy=v-y;
      const start = 'M'+x+','+y, end = ' '+u+','+v;
      const bend = (dx > 0 ? 1 : -1) * (dy > 0 ? 1 : -1) * (e.cross ? .19 : .095);
      return start+' Q'+((x+u)/2 - bend*dy)+','+((y+v)/2 + bend*dx)+end;
    }

    function draw(time) {
      frame = 0;
      const dt = last ? Math.min(.05, (time-last)/1000) : 1/60;
      const snap = reduced.matches || document.hidden || !inside;
      let moving = false;
      fields.forEach(f => {
        moving = step(f.scale, dt, snap) || moving;
        f.region.style.transform = 'scale(' + f.scale.value + ')';
      });
      nodes.forEach(n => {
        if (!drag || drag.node !== n || !drag.moved) {
          moving = step(n.x, dt, snap) || moving;
          moving = step(n.y, dt, snap) || moving;
        }
        moving = step(n.r, dt, snap) || moving;
        n.el.setAttribute('transform', 'translate('+n.x.value+' '+n.y.value+')');
        n.glyph.setAttribute('transform', 'scale('+n.r.value+')');
        if (n.arc) positionArc(n);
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
      fields.forEach(f => {
        const active = main ? has(main, f.tag) : field === f.tag;
        f.scale.target = active && !reduced.matches ? (compact ? 1.018 : 1.035) : 1;
      });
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
      const candidates = [[0,-1],[0,1],[-1,0],[1,0],[0,-1.55],[0,1.55],[-1,-1],[1,-1],[-1,1],[1,1]];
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
          const below = b>0 && n.arc ? 6*scale : 0;
          const top = clamp(n.by*scale + b*(gap+h/2+below)-h/2, 0, height*scale-h);
          const box = [left,top,left+w,top+h];
          const overlap = blocks.some(r => r[0]<box[2]+2 && r[1]<box[3]+2 && r[2]>left-2 && r[3]>top-2);
          if (overlap) continue;
          let cost = Math.abs(a)*2 + Math.abs(b) + (b===1 ? .5 : 0) + (a*(n.bx-width/2)<0 ? 1 : 0);
          // Keep type off the boundary between the paper and a tinted region.
          if (boundaries.some(pt => pt.x*scale>left-2 && pt.x*scale<left+w+2 &&
              pt.y*scale>top-2 && pt.y*scale<top+h+2)) cost += 3;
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
    function render() {
      const n = activeNode(), field = activeTag();
      // Show the same caption, without repeatedly announcing idle changes.
      $('.rm-caption').setAttribute('aria-live', preview ? 'off' : 'polite');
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
        const active = n ? has(n, f.tag) : field === f.tag;
        const dim = !!field && ![...direct,...highlighted].some(q => q.p.area === f.tag);
        f.el.setAttribute('aria-pressed',String(selected === f));
        f.el.classList.toggle('is-current', active);
        f.el.classList.toggle('is-dim', dim);
        f.region.classList.toggle('is-current', active);
        f.region.classList.toggle('is-dim', dim);
      });
      edges.forEach(e => {
        const strong = pair ? e === pair : n ? incident(e,n) : !!field && (highlighted.has(e.a) || highlighted.has(e.b));
        e.path.style.color = strong ? 'var(--rm-'+field+')' : '';
        e.path.classList.toggle('is-dim', !!field && !strong);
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
        $('.rm-related').hidden = selected.links.size === 0;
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
      pointer = null;
      if (over) { over = null; refresh(); }
      targets();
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
    reduced.addEventListener('change',updateMotion);
    document.addEventListener('visibilitychange',() => { refresh(650); wake(); });
    $('.rm-visual').hidden=false;
    $('.rm-legend').hidden=false;
    $('.rm-directory').open=false;
    layout();
    updateMotion();
    let lastWidth=root.clientWidth;
    new ResizeObserver(() => {
      if (lastWidth !== root.clientWidth && root.clientWidth) {
        lastWidth=root.clientWidth;
        layout();
      }
    }).observe(root);
    if ('IntersectionObserver' in window) new IntersectionObserver(entries => {
      inside=entries[0].intersectionRatio >= .35;
      refresh(500);
      wake();
    }, {threshold:.35}).observe(canvas);
    // The bold face can load only after the first hover reveals its title.
    document.fonts?.addEventListener('loadingdone', () => labelAround(activeNode()));
  }
  document.querySelectorAll('[data-research-map]').forEach(mount);
}());
