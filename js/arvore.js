/* Os três desenhos da árvore: antepassados em caixas, a família em volta de
   uma pessoa e o leque. Também o painel que mostra quem foi tocado. */
(function () {
  "use strict";
  const A = window.A, D = A.D, P = A.P, esc = A.esc;
  const AH = D.ahnen; // número -> id
  const idDe = (n) => AH[n];
  const temPais = (n) => !!(AH[2 * n] || AH[2 * n + 1]);
  const certElo = (n) => { // certeza do elo entre o número n e o filho dele
    const filho = idDe(n >> 1);
    if (!filho) return "confirmado";
    return n % 2 === 0 ? P[filho].paiC : P[filho].maeC;
  };
  const Arv = (A.Arvore = {});

  /* ======================================================================
     Antepassados em caixas
     ====================================================================== */
  const BW = 168, BH = 108, GX = 18, LINHA = 172, MARG = 70;

  Arv.caixas = function (palco, opts) {
    const aberto = new Set(opts.aberto || [1, 2, 3]);
    let sel = opts.sel || 1;
    let T = { x: 0, y: 0, k: 1 };
    const camada = document.createElement("div");
    camada.className = "camada";
    palco.innerHTML = "";
    palco.appendChild(camada);
    let pos = new Map(), larg = new Map(), W = 0, H = 0;

    function medir(n) {
      if (aberto.has(n) && temPais(n)) {
        const f = AH[2 * n] ? medir(2 * n) : 0, m = AH[2 * n + 1] ? medir(2 * n + 1) : 0;
        const w = Math.max(BW, f && m ? f + GX + m : f || m);
        larg.set(n, w);
        return w;
      }
      larg.set(n, BW);
      return BW;
    }
    function posicionar(n, esq, prof) {
      let x;
      if (aberto.has(n) && temPais(n)) {
        const cs = [];
        let e = esq;
        if (AH[2 * n]) { cs.push(posicionar(2 * n, e, prof + 1)); e += larg.get(2 * n) + GX; }
        if (AH[2 * n + 1]) cs.push(posicionar(2 * n + 1, e, prof + 1));
        x = cs.reduce((a, b) => a + b, 0) / cs.length;
      } else x = esq + larg.get(n) / 2;
      pos.set(n, { x, y: -prof * LINHA });
      return x;
    }
    function montar() {
      pos = new Map(); larg = new Map();
      medir(1); posicionar(1, 0, 0);
      let minY = 0, maxX = 0;
      pos.forEach((p) => { minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); });
      pos.forEach((p) => { p.x += MARG; p.y += -minY + MARG + 40; });
      W = maxX + BW / 2 + MARG * 2; H = -minY + BH + MARG * 2 + 40;
      const fios = [], cx = [];
      pos.forEach((p, n) => {
        const id = idDe(n), q = P[id];
        const c = n === 1 ? "raiz" : q.c;
        cx.push(`<button class="caixa ${c}${n === sel ? " sel" : ""}" data-n="${n}" style="left:${p.x - BW / 2}px;top:${p.y}px"
          aria-label="${esc(q.n)}, ${esc(A.anos(q))}${q.lugar ? ", " + esc(q.lugar) : ""}. ${esc(A.CERT[q.c]?.nome || "")}">
          ${A.retrato(id)}<span class="nm">${esc(q.n)}</span>
          <small class="anos">${esc(A.anos(q))}</small><small>${esc(A.cidade(q))}</small></button>`);
        if (temPais(n) && !aberto.has(n))
          cx.push(`<button class="abre" data-abre="${n}" style="left:${p.x - 22}px;top:${p.y - 54}px" aria-label="Mostrar os pais de ${esc(q.n)}">${A.ICO.mais}</button>`);
        if (aberto.has(n)) {
          const meio = p.y - (LINHA - BH) / 2;
          [2 * n, 2 * n + 1].forEach((k) => {
            const pp = pos.get(k);
            if (!pp) return;
            fios.push(`<path class="${certElo(k)}" d="M${p.x} ${p.y}V${meio}H${pp.x}V${pp.y + BH}"/>`);
          });
        }
      });
      camada.style.width = W + "px"; camada.style.height = H + "px";
      camada.innerHTML = `<svg class="fios" width="${W}" height="${H}" aria-hidden="true">${fios.join("")}</svg>` + cx.join("");
      aplicar();
    }
    function aplicar() { camada.style.transform = `translate(${T.x}px,${T.y}px) scale(${T.k})`; }
    function limitar() {
      const r = palco.getBoundingClientRect();
      const folga = 120;
      T.x = Math.min(r.width - folga, Math.max(folga - W * T.k, T.x));
      T.y = Math.min(r.height - folga, Math.max(folga - H * T.k, T.y));
    }
    function enquadrar(ns) {
      const r = palco.getBoundingClientRect();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      (ns || [...pos.keys()]).forEach((n) => {
        const p = pos.get(n); if (!p) return;
        x0 = Math.min(x0, p.x - BW / 2); x1 = Math.max(x1, p.x + BW / 2); y0 = Math.min(y0, p.y - 50); y1 = Math.max(y1, p.y + BH);
      });
      const k = Math.min(1, (r.width - 40) / (x1 - x0), (r.height - 90) / (y1 - y0));
      T.k = Math.max(0.12, k);
      T.x = r.width / 2 - ((x0 + x1) / 2) * T.k;
      T.y = (r.height - 60) / 2 - ((y0 + y1) / 2) * T.k + 6;
      aplicar();
    }
    function centrar(n, k) {
      const p = pos.get(n), r = palco.getBoundingClientRect();
      if (!p) return;
      if (k) T.k = k;
      T.x = r.width / 2 - p.x * T.k;
      T.y = r.height / 2 - (p.y + BH / 2) * T.k;
      aplicar();
    }
    function abrir(n) {
      const antes = pos.get(n);
      const sx = antes.x * T.k + T.x, sy = antes.y * T.k + T.y;
      aberto.add(n);
      montar();
      const depois = pos.get(n);
      T.x = sx - depois.x * T.k; T.y = sy - depois.y * T.k;
      limitar(); aplicar();
      opts.aoMudar && opts.aoMudar();
    }
    function zoom(f, cx, cy) {
      const r = palco.getBoundingClientRect();
      if (cx == null) { cx = r.width / 2; cy = r.height / 2; }
      const k = Math.min(2, Math.max(0.12, T.k * f));
      T.x = cx - (cx - T.x) * (k / T.k); T.y = cy - (cy - T.y) * (k / T.k); T.k = k;
      aplicar();
    }

    /* arrastar e aproximar */
    const toques = new Map();
    let arrasto = null, moveu = false;
    palco.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".abre")) return;
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moveu = false;
      if (toques.size === 1) arrasto = { x: e.clientX - T.x, y: e.clientY - T.y, x0: e.clientX, y0: e.clientY };
    });
    palco.addEventListener("pointermove", (e) => {
      if (!toques.has(e.pointerId)) return;
      const antes = toques.get(e.pointerId);
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (toques.size === 2) {
        const [a, b] = [...toques.values()];
        const outro = [...toques.entries()].find(([k]) => k !== e.pointerId)[1];
        const d0 = Math.hypot(antes.x - outro.x, antes.y - outro.y), d1 = Math.hypot(a.x - b.x, a.y - b.y);
        const r = palco.getBoundingClientRect();
        if (d0 > 0) zoom(d1 / d0, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        moveu = true;
        return;
      }
      if (arrasto) {
        if (Math.abs(e.clientX - arrasto.x0) + Math.abs(e.clientY - arrasto.y0) > 6) {
          if (!moveu) { palco.setPointerCapture(e.pointerId); palco.classList.add("arrastando"); }
          moveu = true;
        }
        if (moveu) { T.x = e.clientX - arrasto.x; T.y = e.clientY - arrasto.y; limitar(); aplicar(); }
      }
    });
    const solta = (e) => {
      toques.delete(e.pointerId);
      if (toques.size === 0) { arrasto = null; palco.classList.remove("arrastando"); }
    };
    palco.addEventListener("pointerup", solta);
    palco.addEventListener("pointercancel", solta);
    palco.addEventListener("wheel", (e) => {
      e.preventDefault();
      const r = palco.getBoundingClientRect();
      if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
      else { T.x -= e.deltaX; limitar(); aplicar(); }
    }, { passive: false });
    palco.addEventListener("click", (e) => {
      if (moveu) { moveu = false; return; }
      const ab = e.target.closest("[data-abre]");
      if (ab) { abrir(+ab.dataset.abre); return; }
      const cx = e.target.closest(".caixa");
      if (cx) escolher(+cx.dataset.n, false);
    });
    palco.addEventListener("focusin", (e) => {
      const cx = e.target.closest(".caixa");
      if (!cx || moveu) return;
      const r = palco.getBoundingClientRect(), b = cx.getBoundingClientRect();
      if (b.left < r.left || b.right > r.right || b.top < r.top || b.bottom > r.bottom) centrar(+cx.dataset.n);
    });

    function escolher(n, centralizar = true) {
      sel = n;
      camada.querySelectorAll(".caixa.sel").forEach((b) => b.classList.remove("sel"));
      camada.querySelector(`.caixa[data-n="${n}"]`)?.classList.add("sel");
      if (centralizar) centrar(n);
      opts.aoEscolher && opts.aoEscolher(idDe(n), n);
    }
    /* mostra alguém que é antepassado: abre o caminho até a pessoa */
    function mostrar(id) {
      const ns = (P[id] && P[id].a) || [];
      if (!ns.length) return false;
      const n = ns[0];
      for (let x = n >> 1; x >= 1; x >>= 1) aberto.add(x);
      montar();
      escolher(n, false);
      centrar(n, Math.max(T.k, 0.75));
      return true;
    }
    function maisUma() {
      // abre todas as caixas visíveis que ainda têm pais escondidos
      let abriu = 0;
      [...pos.keys()].forEach((n) => { if (temPais(n) && !aberto.has(n)) { aberto.add(n); abriu++; } });
      montar(); enquadrar();
      return abriu;
    }
    function inicio() {
      aberto.clear();
      const w = palco.clientWidth;
      (w > 900 ? [1, 2, 3, 4, 5, 6, 7] : w > 560 ? [1, 2, 3] : [1]).forEach((n) => aberto.add(n));
      sel = 1; montar(); enquadrar();
    }

    montar();
    return { montar, enquadrar, zoom, mostrar, maisUma, inicio, centrar, escolher, get aberto() { return [...aberto]; }, get sel() { return sel; } };
  };

  /* ======================================================================
     Família em volta de uma pessoa
     ====================================================================== */
  const cartao = (id, extra = "", cls = "") => {
    const q = P[id];
    if (!q) return "";
    return `<button class="caixa ${q.c} ${cls}" data-id="${esc(id)}" aria-label="${esc(q.n)}, ${esc(A.anos(q))}">
      ${A.retrato(id)}<span class="nm">${esc(q.n)}</span><small class="anos">${esc(A.anos(q))}</small>
      <small>${extra || esc(A.cidade(q))}</small></button>`;
  };
  Arv.emVolta = function (el, id, aoEscolher) {
    const p = P[id];
    const linhas = [];
    const fila = (rot, html) => html && linhas.push(`<p class="rot-fila">${rot}</p><div class="fila">${html}</div>`);
    const pais = [p.pai, p.mae].filter(Boolean);
    const avos = [];
    pais.forEach((x) => { if (P[x].pai) avos.push(P[x].pai); if (P[x].mae) avos.push(P[x].mae); });
    fila("Avós", avos.map((a) => cartao(a)).join(""));
    fila("Pais", [["pai", "Pai"], ["mae", "Mãe"]].filter(([k]) => p[k]).map(([k]) =>
      `<div>${cartao(p[k])}<p class="elo">${A.certChip(p[k + "C"])}</p></div>`).join(""));
    const conj = (p.cj || []).filter((c) => c[0] && P[c[0]]);
    const soltos = (p.cj || []).filter((c) => !c[0]);
    fila(conj.length ? "Casal" : "Pessoa", `<div class="par-casal">${cartao(id, esc(A.cidade(p)), "centro")}${conj.map((c) => cartao(c[0])).join("")}</div>` +
      (soltos.length ? `<p class="vazio">${soltos.map((c) => esc(c[2] + ": " + c[1])).join(" · ")}</p>` : ""));
    fila("Irmãos", (p.ir || []).map((x) => cartao(x)).join(""));
    fila("Filhos", (p.fi || []).map((x) => cartao(x)).join("") + (p.of && p.of.length ? `<p class="vazio">Outros filhos conhecidos: ${p.of.map(esc).join(", ")}</p>` : ""));
    const netos = [].concat(...(p.fi || []).map((f) => P[f].fi || []));
    fila("Netos", netos.map((x) => cartao(x)).join(""));
    el.innerHTML = `<div class="em-volta">${linhas.join("")}</div>`;
    el.querySelector(".em-volta").addEventListener("click", (e) => {
      const b = e.target.closest("[data-id]");
      if (b) aoEscolher(b.dataset.id);
    });
  };

  /* ======================================================================
     Leque
     ====================================================================== */
  const cor = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const hex = (h) => { h = h.replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&"); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); };
  const mistura = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v * t + y[i] * (1 - t))).join(",")})`; };
  const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const lum = (rgb) => { const v = rgb.match(/\d+/g).map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };

  Arv.leque = function (el, centro, opts = {}) {
    const G = opts.geracoes || 5;
    const papel = cor("--papel"), tinta = cor("--tinta");
    const LINHAS = ["--l-pai-pai", "--l-pai-mae", "--l-mae-pai", "--l-mae-mae"].map(cor);
    const larguras = [0, 64, 64, 66, 84, 100, 112, 120, 128];
    const r0 = 66;
    const raios = [r0];
    for (let g = 1; g <= G; g++) raios.push(raios[g - 1] + larguras[g]);
    const R = raios[G];
    const ABRE = 200 * Math.PI / 180, T1 = Math.PI / 2 + ABRE / 2; // da esquerda para a direita
    const cx = R + 8, cy = R + 8;
    const altura = cy + Math.max(r0 + 8, R * Math.sin((ABRE - Math.PI) / 2) + 10);
    const pt = (r, t) => [cx + r * Math.cos(t), cy - r * Math.sin(t)];
    const setor = (r1, r2, a1, a2) => {
      const [x1, y1] = pt(r2, a1), [x2, y2] = pt(r2, a2), [x3, y3] = pt(r1, a2), [x4, y4] = pt(r1, a1);
      const g = a1 - a2 > Math.PI ? 1 : 0;
      return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r2} ${r2} 0 ${g} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}L${x3.toFixed(1)} ${y3.toFixed(1)}A${r1} ${r1} 0 ${g} 0 ${x4.toFixed(1)} ${y4.toFixed(1)}Z`;
    };
    // números relativos ao centro: 1 = centro; 2k, 2k+1 = pais de k
    const rel = { 1: centro };
    for (let k = 1; k < 2 ** G; k++) {
      const id = rel[k];
      if (!id) continue;
      if (P[id].pai) rel[2 * k] = P[id].pai;
      if (P[id].mae) rel[2 * k + 1] = P[id].mae;
    }
    const caminhos = [], textos = [];
    const escala = (el.clientWidth || 600) / (2 * (R + 8));
    /* cor do nome dentro do setor: branco ou a tinta, o que contrastar mais,
       como sempre foi. Só quando essa escolha não chega a 4,5:1 (3:1 em letra
       de 24 px ou mais) entra o branco ou a tinta mais escura do tema, puxada
       para o preto só o necessário; no escuro a tinta é clara e o nome
       branco ficava a 3:1 em cima das cores médias */
    const branco = "rgb(255,255,255)", tintaRgb = mistura(tinta, tinta, 1);
    const escura = lum(tintaRgb) < lum(mistura(papel, papel, 1)) ? tinta : papel;
    const corDoNome = (fill, px) => {
      const min = px >= 24 ? 3 : 4.5;
      const antes = contraste(fill, branco) >= contraste(fill, tintaRgb) ? "#ffffff" : tinta;
      if (contraste(fill, antes === tinta ? tintaRgb : branco) >= min) return antes;
      if (contraste(fill, branco) >= min) return "#ffffff";
      let t = 1, esc = mistura(escura, "#000000", t);
      while (contraste(fill, esc) < min && t > 0) { t = Math.max(0, t - 0.05); esc = mistura(escura, "#000000", t); }
      return contraste(fill, esc) >= contraste(fill, branco) ? esc : "#ffffff";
    };
    const AJ = Math.max(1, 10.5 / (12 * escala)); // letra nunca menor que ~10,5 px na tela
    for (let g = 1; g <= G; g++) {
      const n = 2 ** g, d = ABRE / n;
      for (let i = 0; i < n; i++) {
        const k = n + i, id = rel[k];
        const a1 = T1 - i * d, a2 = T1 - (i + 1) * d;
        const r1 = raios[g - 1] + 1, r2 = raios[g];
        if (!id) {
          if (rel[k >> 1]) caminhos.push(`<path d="${setor(r1, r2, a1, a2)}" fill="none" style="stroke:${mistura(tinta, papel, 0.22)};stroke-dasharray:3 4;stroke-width:1;cursor:default" aria-hidden="true"/>`);
          continue;
        }
        const q = P[id];
        const base = g === 1 ? LINHAS[i === 0 ? 0 : 3] : LINHAS[i >> (g - 2)];
        const filho = P[rel[k >> 1]];
        const c = (k % 2 === 0 ? filho.paiC : filho.maeC) || "hipotese";
        const caminho = q.c;
        const forca = caminho === "confirmado" ? 1 : caminho === "provavel" ? 0.55 : 0.22;
        const fill = mistura(base, papel, forca);
        const corTxt = (px) => corDoNome(fill, px);
        const sel = opts.sel === id ? " sel" : "";
        caminhos.push(`<path class="s${sel}" d="${setor(r1, r2, a1, a2)}" fill="${fill}" data-id="${esc(id)}" data-k="${k}" tabindex="-1" role="button"
          aria-label="${esc(q.n)}, ${esc(A.anos(q))}. ${esc(A.CERT[caminho]?.nome || "")}"${caminho === "hipotese" ? ` style="stroke-dasharray:4 3"` : ""}><title>${esc(q.n)} (${esc(A.anos(q))})</title></path>`);
        // texto
        const meio = (a1 + a2) / 2, rm = (r1 + r2) / 2;
        const arco = rm * d, fundo = r2 - r1;
        const partes = q.n.replace(/,.*$/, "").split(" ").filter((w) => !/^(de|da|do|dos|das|e)$/i.test(w));
        const nome1 = partes[0] || q.n, sob = partes.length > 1 ? partes[partes.length - 1] : "";
        if (arco >= fundo * 1.25) {
          // ao longo do arco
          const fs = Math.min(arco / 4, Math.max(10, Math.min(15, arco / 9)) * AJ);
          const cabe = Math.floor(arco / (fs * 0.56));
          let l1 = nome1, l2 = g <= 2 ? sob : "";
          if (g <= 1 && (nome1 + " " + sob).length <= cabe) { l1 = nome1 + " " + sob; l2 = ""; }
          if (l1.length > cabe) l1 = l1.slice(0, Math.max(1, cabe - 1)) + ".";
          if (l2.length > cabe) l2 = l2.slice(0, Math.max(1, cabe - 1)) + ".";
          let rot = 90 - meio * 180 / Math.PI;
          const [tx, ty] = pt(rm, meio);
          if (meio < 0) rot += 180;
          textos.push(`<text transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${rot.toFixed(1)})" fill="${corTxt(fs * escala)}" font-size="${fs.toFixed(1)}">` +
            (l2 ? `<tspan x="0" dy="-0.55em">${esc(l1)}</tspan><tspan x="0" dy="1.15em">${esc(l2)}</tspan>` : esc(l1)) + `</text>`);
        } else if (arco >= 8) {
          // na direção do raio
          const fs = Math.min(arco * 0.8, Math.max(8, Math.min(13, arco * 0.62)) * AJ);
          const cabe = Math.floor((fundo - 8) / (fs * 0.56));
          let t = nome1;
          if (t.length > cabe) t = t.slice(0, Math.max(1, cabe - 1)) + ".";
          let rot = -meio * 180 / Math.PI;
          const [tx, ty] = pt(rm, meio);
          if (meio > Math.PI / 2) rot += 180;
          textos.push(`<text transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${rot.toFixed(1)})" fill="${corTxt(fs * escala)}" font-size="${fs.toFixed(1)}">${esc(t)}</text>`);
        }
        // a linha continua além da borda
        if (g === G && (q.pai || q.mae)) {
          const [px, py] = pt(r2 + 5, meio);
          textos.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.4" fill="${base}"/>`);
        }
      }
    }
    const pc = P[centro];
    const nomeC = A.primeiroNome(pc.n);
    const centroSel = opts.sel === centro ? " sel" : "";
    // a direção pode dar ao centro uma cor própria (--centro); sem ela, a cor da capa
    const fundoC = cor("--centro") || cor("--capa"), tintaC = cor("--centro-tinta") || cor("--capa-tinta");
    const tamNome = Math.min((nomeC.length > 8 ? 15 : 19) * AJ, (2 * r0 - 18) / (nomeC.length * 0.6)), tamAno = Math.min(11.5 * AJ, 17);
    caminhos.push(`<circle cx="${cx}" cy="${cy}" r="${r0 - 2}" fill="${fundoC}" class="s${centroSel}" data-id="${esc(centro)}" data-k="1" tabindex="-1" role="button" aria-label="${esc(pc.n)}" style="cursor:pointer"><title>${esc(pc.n)}</title></circle>`);
    textos.push(`<text class="centro-nome" x="${cx}" y="${cy - 6}" fill="${tintaC}" font-size="${tamNome.toFixed(1)}">${esc(nomeC)}</text>`);
    textos.push(`<text x="${cx}" y="${(cy + 6 + tamAno).toFixed(1)}" fill="${tintaC}" font-size="${tamAno.toFixed(1)}" style="font-family:var(--f-dado);font-weight:400">${esc(A.anos(pc))}</text>`);
    const W = 2 * (R + 8);
    el.innerHTML = `<svg class="leque" viewBox="0 0 ${W} ${altura.toFixed(0)}" role="group" aria-label="Leque dos antepassados de ${esc(pc.n)}, ${G} gerações. As setas andam pelo leque: para cima vão aos pais, para baixo ao filho e para os lados pela mesma geração. Enter abre a pessoa.">${caminhos.join("")}${textos.join("")}</svg>`;
    const svg = el.querySelector("svg");
    const ativa = (alvo) => { const id = alvo.closest("[data-id]")?.getAttribute("data-id"); if (id && opts.aoEscolher) opts.aoEscolher(id); };
    svg.addEventListener("click", (e) => ativa(e.target));
    // o leque é uma parada só do Tab (eram até 127, uma por pessoa); as setas andam dentro dele
    const porK = new Map([...svg.querySelectorAll("[data-k]")].map((e) => [+e.dataset.k, e]));
    const inicial = (opts.sel && [...porK.values()].find((e) => e.dataset.id === opts.sel)) || porK.get(1);
    inicial.setAttribute("tabindex", "0");
    svg.addEventListener("keydown", (e) => {
      const k = +(e.target.dataset?.k || 0);
      if (!k) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ativa(e.target); return; }
      const g = Math.floor(Math.log2(k));
      let alvo = null;
      if (e.key === "ArrowUp") alvo = porK.get(2 * k) || porK.get(2 * k + 1);
      else if (e.key === "ArrowDown") alvo = porK.get(k >> 1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const passo = e.key === "ArrowRight" ? 1 : -1;
        for (let j = k + passo; j >= 2 ** g && j < 2 ** (g + 1); j += passo) if (porK.has(j)) { alvo = porK.get(j); break; }
      } else if (e.key === "Home") alvo = porK.get(1);
      else return;
      e.preventDefault();
      if (!alvo) return;
      e.target.setAttribute("tabindex", "-1");
      alvo.setAttribute("tabindex", "0");
      alvo.focus();
    });
    return svg;
  };

  /* ======================================================================
     Painel de quem foi tocado
     ====================================================================== */
  /* o número de antepassado diz o sexo (par: homem, ímpar: mulher); de quem não é antepassado não se sabe */
  const filhoOuFilha = (id) => { const a = P[id] && P[id].a; return a && a[0] > 1 ? (a[0] % 2 ? "filha" : "filho") : "filho ou filha"; };
  Arv.painel = function (el, id, acoes) {
    const p = P[id];
    if (!p) { el.hidden = true; return; }
    const primeiro = (p.sabe || "").split("</p>")[0];
    const lig = (rot, x, c) => x && P[x] ? `<li>${A.pessoaLinha(x, c ? A.certChip(c, "elo " + A.CERT[c].curto.toLowerCase()) : rot, "button").replace('<button class="pessoa-linha"', `<button class="pessoa-linha" data-sel="${esc(x)}" style="width:100%;border:0;background:none;cursor:pointer;text-align:left"`)}</li>` : "";
    el.innerHTML = `<button class="ico fechar" data-fechar aria-label="Fechar o painel">${A.ICO.fechar}</button>
      <div class="topo-painel">${A.retrato(id)}<div><h2>${esc(p.n)}</h2></div></div>
      <p class="par">${esc(A.parentesco(id))}</p>
      ${A.anos(p) ? `<p class="vida">${esc(A.anos(p))}</p>` : ""}
      ${p.lugar ? `<p class="mudo" style="margin:0 0 8px">${esc(A.lugarTxt(p))}</p>` : ""}
      ${A.certChip(p.c, A.CERT[p.c]?.nome)}
      ${A.fatosPessoa ? A.fatosPessoa(id) : ""}
      ${A.chance && A.chance(id) != null && id !== D.raiz ? `<p class="chance-curta">${esc(A.chanceTxt(id))}<b>${A.pct(A.chance(id))}</b></p>` : ""}
      <div class="acoes"><a class="btn cheio" href="#/pessoa/${encodeURIComponent(id)}">Abrir a página</a>
        ${acoes || ""}</div>
      ${p.tt ? `<p class="historia-tt" style="font-size:1.2rem">${esc(p.tt)}</p>` : ""}
      ${primeiro ? `<div class="resumo-txt">${primeiro}</p></div>` : ""}
      <div class="familia-bloco" style="margin-top:14px"><ul>
        ${lig("pai", p.pai, p.paiC)}${lig("mãe", p.mae, p.maeC)}
        ${(p.cj || []).filter((c) => c[0]).map((c) => lig(c[2].toLowerCase(), c[0])).join("")}
        ${(p.fi || []).map((f) => lig(filhoOuFilha(f), f)).join("")}
      </ul></div>`;
    el.hidden = false;
  };
})();
