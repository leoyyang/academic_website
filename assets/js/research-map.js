(function () {
  "use strict";
  document.querySelectorAll("[data-research-map]").forEach(function (root) {
    var data = JSON.parse(root.querySelector(".rm-data").textContent);
    var zh = root.dataset.lang === "zh", projects = data.projects, areas = data.areas;
    var selected = "interpretable_text", kind = "all", field = "";
    var svgNS = "http://www.w3.org/2000/svg", positions = [175, 500, 825];
    var marks = {}, areaButtons = root.querySelectorAll("[data-area]");
    var directory = root.querySelector(".rm-directory");
    var mobile = window.matchMedia("(max-width: 767px)");
    function tr(en, cn) { return zh ? cn : en; }
    function member(p, id) { return p.area === id || p.also.indexOf(id) !== -1; }
    function matches(p) { return (kind === "all" || p.kind === kind) && (!field || member(p, field)); }
    function element(tag, attrs, parent) {
      var e = document.createElementNS(svgNS, tag);
      Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (parent) parent.appendChild(e);
      return e;
    }
    function label(parent, x, y, lines, cls) {
      var t = element("text", { x: x, y: y, "text-anchor": "middle", "class": cls }, parent);
      lines.forEach(function (line, i) {
        element("tspan", { x: x, dy: i ? "1.2em" : "0" }, t).textContent = line;
      });
    }
    function splitWords(text, max) {
      if (zh) return text.length > 18 ? [text.slice(0, 18), text.slice(18)] : [text];
      var lines = [""];
      text.split(" ").forEach(function (word) {
        var i = lines.length - 1;
        if ((lines[i] + " " + word).trim().length > max) lines.push(word);
        else lines[i] = (lines[i] + " " + word).trim();
      });
      return lines;
    }
    function show(p) {
      if (!p) return;
      root.querySelector(".rm-detail-kind").textContent = tr(p.kind === "paper" ? "Paper" : "Software & data", p.kind === "paper" ? "论文" : "工具与数据");
      root.querySelector(".rm-detail-title").textContent = p.title;
      root.querySelector(".rm-detail-description").textContent = p.description;
      root.querySelector(".rm-detail-venue").textContent = p.venue;
      var link = root.querySelector(".rm-detail-link");
      link.href = p.url;
      link.textContent = tr(p.kind === "paper" ? "Explore this paper →" : "Open this tool →", p.kind === "paper" ? "查看论文 →" : "打开工具 →");
      var color = getComputedStyle(root).getPropertyValue(p.area ? "--rm-" + p.area : "--muted");
      root.querySelector(".rm-detail").style.borderLeftColor = color;
    }
    function activeProject() { return projects.find(function (p) { return p.id === selected; }); }
    function select(p) { selected = p.id; refresh(); }
    function chooseField(id) { field = field === id ? "" : id; refresh(); }
    function refresh() {
      var visible = projects.filter(matches);
      if (!visible.some(function (p) { return p.id === selected; })) selected = visible.length ? visible[0].id : "";
      projects.forEach(function (p) {
        var mark = marks[p.id], eligible = matches(p);
        if (mark) {
          mark.setAttribute("data-muted", !eligible);
          mark.setAttribute("data-selected", p.id === selected);
          mark.setAttribute("aria-pressed", p.id === selected);
          mark.setAttribute("tabindex", eligible ? "0" : "-1");
          mark.setAttribute("aria-disabled", !eligible);
        }
        var item = directory.querySelector('[data-project="' + p.id + '"]');
        item.hidden = !eligible;
      });
      directory.querySelectorAll("section").forEach(function (section) {
        section.hidden = !Array.from(section.querySelectorAll("li")).some(function (li) { return !li.hidden; });
      });
      root.querySelectorAll("[data-kind]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.kind === kind); });
      areaButtons.forEach(function (b) {
        b.setAttribute("aria-pressed", b.dataset.area === field);
        b.querySelector(".rm-count").textContent = projects.filter(function (p) { return (kind === "all" || p.kind === kind) && member(p, b.dataset.area); }).length;
      });
      root.querySelectorAll("[data-svg-area]").forEach(function (g) { g.setAttribute("aria-pressed", g.dataset.svgArea === field); });
      if (visible.length) {
        root.querySelector(".rm-detail").hidden = false;
        show(activeProject());
      } else {
        root.querySelector(".rm-detail").hidden = true;
      }
      directory.querySelector("summary").textContent = kind === "all" && !field
        ? tr("Browse all " + projects.length + " papers & tools", "浏览全部 " + projects.length + " 项研究与工具")
        : tr("Browse " + visible.length + " matching projects", "浏览符合条件的 " + visible.length + " 个项目");
    }
    var svg = element("svg", { viewBox: "0 0 1000 390", role: "group", "aria-label": tr("Research map. Use Tab to select a project and Enter to show its details.", "研究图谱。按 Tab 选择项目，按回车查看详情。") }, root.querySelector(".rm-canvas"));
    areas.forEach(function (a, i) {
      areas.slice(i + 1).forEach(function (b, offset) {
        var shared = projects.filter(function (p) { return member(p, a.id) && member(p, b.id); });
        if (!shared.length) return;
        var start = positions[i] + 112, end = positions[i + offset + 1] - 112;
        var path = element("path", { d: "M" + start + " 218 C" + (start + 40) + " 247 " + (end - 40) + " 247 " + end + " 218", "class": "rm-connection", "data-fields": a.id + " " + b.id }, svg);
        element("title", {}, path).textContent = a.label + " / " + b.label + ": " + shared.map(function (p) { return p.label; }).join("; ");
      });
    });
    areas.forEach(function (a, index) {
      var x = positions[index], group = element("g", { "class": "rm-" + a.id }, svg);
      element("circle", { cx: x, cy: 205, r: 112, "class": "rm-area-halo" }, group);
      var heading = element("g", { "class": "rm-area-label", role: "button", tabindex: "0", "data-svg-area": a.id, "aria-label": a.label, "aria-pressed": "false" }, group);
      var titleLines = splitWords(a.label, 24);
      label(heading, x, titleLines.length > 1 ? 40 : 53, titleLines, "rm-area-title");
      label(group, x, 345, splitWords(a.question, 34), "rm-area-question");
      heading.addEventListener("click", function () { chooseField(a.id); });
      heading.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); chooseField(a.id); } });
      var own = projects.filter(function (p) { return p.area === a.id; });
      own.forEach(function (p, i) {
        var columns = own.length > 6 ? 3 : 2, rows = Math.ceil(own.length / columns);
        var row = Math.floor(i / columns), nInRow = Math.min(columns, own.length - row * columns);
        var px = x + ((i % columns) - (nInRow - 1) / 2) * 54;
        var py = 205 + (row - (rows - 1) / 2) * 54;
        var mark = element("g", { transform: "translate(" + px + " " + py + ")", "class": "rm-project", role: "button", tabindex: "0", "aria-label": p.label + ". " + tr("Show details", "查看详情"), "data-id": p.id }, group);
        element("circle", { r: 23, "class": "rm-hit" }, mark);
        if (p.kind === "paper") element("circle", { r: 15, "class": "rm-mark" }, mark);
        else element("rect", { x: -13, y: -13, width: 26, height: 26, rx: 2, transform: "rotate(45)", "class": "rm-mark" }, mark);
        element("text", { y: 4, "class": "rm-number" }, mark).textContent = String(projects.indexOf(p) + 1).padStart(2, "0");
        element("title", {}, mark).textContent = p.label;
        mark.addEventListener("click", function () { if (matches(p)) select(p); });
        mark.addEventListener("keydown", function (e) {
          if ((e.key === "Enter" || e.key === " ") && matches(p)) { e.preventDefault(); select(p); }
          if (e.key === "Escape") { field = ""; kind = "all"; refresh(); }
        });
        mark.addEventListener("focus", function () { if (matches(p)) show(p); });
        mark.addEventListener("mouseenter", function () { if (matches(p)) show(p); });
        mark.addEventListener("mouseleave", function () { show(activeProject()); });
        mark.addEventListener("blur", function () { show(activeProject()); });
        marks[p.id] = mark;
      });
    });
    areaButtons.forEach(function (b) { b.addEventListener("click", function () { chooseField(b.dataset.area); }); });
    root.querySelectorAll("[data-kind]").forEach(function (b) { b.addEventListener("click", function () { kind = b.dataset.kind; refresh(); }); });
    root.querySelector(".rm-reset").addEventListener("click", function () { kind = "all"; field = ""; selected = "interpretable_text"; refresh(); });
    function responsive() { directory.open = mobile.matches; }
    mobile.addEventListener("change", responsive);
    responsive();
    root.querySelector(".rm-controls").hidden = false;
    root.querySelector(".rm-visual").hidden = false;
    refresh();
    // Recompute the selected accent if the site's light/dark theme changes.
    new MutationObserver(function () { show(activeProject()); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  });
}());
