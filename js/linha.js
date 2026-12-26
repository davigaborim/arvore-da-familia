/* Linha do tempo de bolinhas, o mapa do caminho no perfil e a chance de cada
   antepassado. Cada pessoa é uma bolinha no ano em que nasceu, ligada aos pais.
   A forma muda com a direção visual (data-direcao no <html>):
     a: anos na horizontal (na vertical em tela estreita)
     b: anos na vertical, mais antigo em cima
     c: anos em anéis, Davi no centro */
(function () {
  "use strict";
  const A = window.A, D = A.D, P = A.P, AH = D.ahnen, esc = A.esc;

  /* ======================================================================
     Chance de ser antepassado
     ====================================================================== */
  // registro lido, indício forte, só árvore da internet. "familia" (relato
  // da família) não aparece hoje em nenhum elo de antepassado; vale como indício.
  const PESO = (A.PESO = { confirmado: 0.98, provavel: 0.75, hipotese: 0.45, familia: 0.75 });
  const certDoElo = (filho, pai) => (P[filho].pai === pai ? P[filho].paiC : P[filho].maeC) || "hipotese";
  const filhosNoCaminho = (id) => (P[id].fi || []).filter((c) => P[c] && P[c].a && (P[c].pai === id || P[c].mae === id));

  const memo = new Map();
  /* a(pai) = 1 − Π (1 − q(filho→pai) · a(filho)), com a(Davi) = 1 */
  A.chance = (id) => {
    if (id === D.raiz) return 1;
    const p = P[id];
    if (!p || !p.a) return null;
    if (memo.has(id)) return memo.get(id);
    let resto = 1;
    for (const c of filhosNoCaminho(id)) resto *= 1 - PESO[certDoElo(c, id)] * A.chance(c);
    const v = 1 - resto;
    memo.set(id, v);
    return v;
  };
  /* cada linha até Davi: os ids de cima para baixo e o produto dos elos */
  A.linhas = (id) => {
    const p = P[id];
    if (!p || !p.a || id === D.raiz) return [];
    return p.a.map((n) => {
      const ids = [];
      let v = 1;
      for (let k = n; k >= 1; k >>= 1) {
        ids.push(AH[k]);
        if (k > 1) v *= PESO[certDoElo(AH[k >> 1], AH[k])];
      }
      return { n, ids, v };
    }).sort((x, y) => y.v - x.v || x.n - y.n);
  };
  /* a pessoa que diferencia cada linha das outras (para dar nome à linha) */
  A.marcoDaLinha = (ls) => ls.map((L, i) => {
    const outras = ls.filter((_, j) => j !== i).map((o) => new Set(o.ids));
    return L.ids.slice(1).find((x) => outras.every((s) => !s.has(x))) || L.ids.slice(1).find((x) => outras.some((s) => !s.has(x))) || null;
  });
  A.pct = (v) => (v >= 0.995 ? "99%" : v < 0.01 ? "menos de 1%" : Math.round(v * 100) + "%");
  A.antepassadoDe = (id) => { const a = P[id] && P[id].a; return a && a[0] > 1 && a[0] % 2 === 1 ? "antepassada" : "antepassado"; };
  A.chanceTxt = (id) => { const v = A.chance(id); return v == null || id === D.raiz ? "" : `Chance de ser ${A.antepassadoDe(id)} de ${A.nomeCurto(D.raiz)}: `; };

  /* ======================================================================
     Anos
     ====================================================================== */
  const anoDe = (p) => {
    const s = p.nasc || "";
    const e = s.match(/entre (\d{4}) e (\d{4})/);
    if (e) return Math.round((+e[1] + +e[2]) / 2);
    const m = s.match(/\d{4}/);
    return m ? +m[0] : null;
  };
  const estimado = (p) => !!p.est || /cerca|antes|depois|entre|anos \d|estimativa|por volta/i.test(p.nasc || "");

  /* ======================================================================
     Posição de cada pessoa: t = ano, u = lugar na árvore.
     Árvore arrumada pelos números de antepassado (pai antes da mãe). Quem
     aparece por mais de uma linha fica no primeiro lugar em que aparece; a
     outra linha chega até ele por um fio mais comprido.
     ====================================================================== */
  let LAY = null;
  function layout() {
    if (LAY) return LAY;
    const FX = 14; // anos por faixa, para duas pessoas da mesma época não se encostarem
    const visto = new Set();
    const ano = new Map();
    const anoAnc = (id, filhoAno) => {
      if (ano.has(id)) return ano.get(id);
      const v = anoDe(P[id]) ?? (filhoAno != null ? filhoAno - 28 : 1900);
      ano.set(id, v);
      return v;
    };
    function rec(n, filhoAno) {
      const id = AH[n];
      if (!id || visto.has(id)) return null;
      visto.add(id);
      const t = anoAnc(id, filhoAno);
      const fx = Math.floor(t / FX);
      const s0 = rec(2 * n, t), s1 = rec(2 * n + 1, t);
      const x = new Map([[id, 0]]), L = new Map([[fx, 0]]), R = new Map([[fx, 0]]);
      const junta = (s, o) => {
        s.x.forEach((v, k) => x.set(k, v + o));
        s.L.forEach((v, k) => L.set(k, Math.min(L.has(k) ? L.get(k) : Infinity, v + o)));
        s.R.forEach((v, k) => R.set(k, Math.max(R.has(k) ? R.get(k) : -Infinity, v + o)));
      };
      if (s0 && s1) {
        let d = 1;
        s0.R.forEach((r0, k) => { for (const dk of [-1, 0, 1]) { const l1 = s1.L.get(k + dk); if (l1 != null) d = Math.max(d, r0 - l1 + 1); } });
        junta(s0, -d / 2); junta(s1, d / 2);
      } else if (s0 || s1) junta(s0 || s1, 0);
      return { x, L, R };
    }
    const arv = rec(1, null);
    const nos = new Map();
    arv.x.forEach((u, id) => nos.set(id, { id, t: ano.get(id), u, est: estimado(P[id]), anc: true }));

    // parentes de sangue de hoje: quem tem pai ou mãe na linha do tempo
    const colat = [];
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const id of Object.keys(P)) {
        if (nos.has(id)) continue;
        const p = P[id];
        if ((p.pai && nos.has(p.pai)) || (p.mae && nos.has(p.mae))) {
          const pais = [p.pai, p.mae].filter((x) => x && nos.has(x));
          const irmao = (p.ir || []).find((x) => nos.has(x) && nos.get(x).anc);
          const ancora = irmao ? nos.get(irmao).u : pais.reduce((s, x) => s + nos.get(x).u, 0) / pais.length;
          const tp = Math.max(...pais.map((x) => nos.get(x).t));
          const t = anoDe(p);
          nos.set(id, { id, t: t ?? tp + 30, u: ancora, est: t == null || estimado(p), sem: t == null, anc: false, ancora: irmao || pais[0] });
          colat.push(id);
          mudou = true;
        }
      }
    }
    const usados = new Map();
    colat.forEach((id) => {
      const n = nos.get(id), k = usados.get(n.ancora) || 0;
      usados.set(n.ancora, k + 1);
      n.u += (k % 2 ? -1 : 1) * 0.9 * (Math.floor(k / 2) + 1);
    });

    const fios = [];
    nos.forEach((n, id) => {
      for (const q of ["pai", "mae"]) {
        const x = P[id][q];
        if (x && nos.has(x)) fios.push({ f: id, p: x, c: P[id][q + "C"] || "hipotese" });
      }
    });
    let t0 = Infinity, t1 = -Infinity, u0 = Infinity, u1 = -Infinity;
    nos.forEach((n) => { t0 = Math.min(t0, n.t); t1 = Math.max(t1, n.t); u0 = Math.min(u0, n.u); u1 = Math.max(u1, n.u); });
    LAY = { nos, fios, t0, t1, u0, u1 };
    return LAY;
  }
  A.Linha = { layout };
  A.Linha.naLinha = (id) => layout().nos.has(id);

  /* o que acende quando se escolhe alguém: pessoas e fios até Davi */
  A.Linha.caminho = (id) => {
    const L = layout();
    const pes = new Set(), fios = new Set(), porLinha = [];
    if (!id || !L.nos.has(id) || id === D.raiz) return { pes, fios, porLinha };
    const marcaLinha = (ids) => {
      const f = new Set();
      ids.forEach((x, i) => { pes.add(x); if (i < ids.length - 1) { const k = ids[i + 1] + ">" + x; fios.add(k); f.add(k); } });
      return f;
    };
    if (P[id].a) A.linhas(id).forEach((ln) => porLinha.push({ ids: new Set(ln.ids), fios: marcaLinha(ln.ids) }));
    else {
      // parente de hoje: sobe pelos pais até os antepassados e desce pelas linhas deles
      const fila = [id];
      pes.add(id);
      while (fila.length) {
        const x = fila.shift();
        for (const q of ["pai", "mae"]) {
          const y = P[x][q];
          if (!y || !L.nos.has(y)) continue;
          fios.add(x + ">" + y);
          if (pes.has(y)) continue;
          pes.add(y);
          if (P[y].a) A.linhas(y).forEach((ln) => marcaLinha(ln.ids));
          else fila.push(y);
        }
      }
    }
    return { pes, fios, porLinha };
  };
  /* para quem não está na linha do tempo: o parente mais perto que está */
  A.Linha.parenteNaLinha = (id) => {
    const vistos = new Set([id]), fila = [id];
    while (fila.length) {
      const x = fila.shift(), p = P[x];
      if (!p) continue;
      const viz = [p.pai, p.mae, ...(p.cj || []).map((c) => c[0]), ...(p.fi || []), ...(p.ir || [])].filter((y) => y && P[y] && !vistos.has(y));
      for (const y of viz) { if (A.Linha.naLinha(y)) return y; vistos.add(y); fila.push(y); }
    }
    return null;
  };

  /* ======================================================================
     Desenho
     ====================================================================== */
  A.Linha.modo = (w) => {
    const d = document.documentElement.dataset.direcao;
    if (d === "c") return "r";
    if (d === "a") return w >= 720 ? "h" : "v";
    return "v";
  };
  const EA = 2.6, EU = 15, ER = 1.25; // px por ano, px por lugar, px por ano no anel
  const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nomeSemSufixo = (n) => n.replace(/,(?!\s*(o|a) [A-ZÀ-Ú]).*$/, "");
  const nomeCurtoDe = (n) => {
    const ps = A.semAposto(n).split(/\s+/).filter((w) => !/^(de|da|do|dos|das|e)$/i.test(w));
    return ps.length > 1 ? ps[0] + " " + ps[ps.length - 1] : ps[0] || n;
  };
  const faixaChance = (v) => (v == null ? "" : v >= 0.5 ? "6" : v >= 0.2 ? "5" : v >= 0.1 ? "4" : v >= 0.05 ? "3" : v >= 0.02 ? "2" : v >= 0.01 ? "1" : "0");
  A.Linha.FAIXAS = [["6", "50% ou mais"], ["5", "20 a 50%"], ["4", "10 a 20%"], ["3", "5 a 10%"], ["2", "2 a 5%"], ["1", "1 a 2%"], ["0", "menos de 1%"]];

  /* op: { modo, aoTocar(id), perfil: bool (a página rola por cima), rotulos: "zoom"|"acesos" } */
  A.Linha.criar = function (casa, op = {}) {
    const L = layout();
    const el = document.createElement("div");
    el.className = "lt" + (op.perfil ? " lt-perfil" : "");
    casa.appendChild(el);
    const NS = "http://www.w3.org/2000/svg";
    el.innerHTML = `<svg class="lt-svg" role="img" aria-label="Linha do tempo: cada pessoa é uma bolinha no ano de nascimento, ligada aos pais.">
      <g class="lt-cam"><g class="lt-regua"></g><g class="lt-manchas"></g><g class="lt-bigodes"></g><g class="lt-fios"></g><g class="lt-bolas"></g><g class="lt-nomes"></g></g><g class="lt-eixo"></g></svg>
      <div class="lt-ano-fundo" aria-hidden="true"></div><div class="lt-dica" hidden></div>`;
    const svg = el.querySelector("svg"), cam = el.querySelector(".lt-cam");
    const gR = el.querySelector(".lt-regua"), gF = el.querySelector(".lt-fios"), gB = el.querySelector(".lt-bolas"), gN = el.querySelector(".lt-nomes"), gE = el.querySelector(".lt-eixo");
    const dica = el.querySelector(".lt-dica"), anoFundo = el.querySelector(".lt-ano-fundo");
    const gM = el.querySelector(".lt-manchas"), gG = el.querySelector(".lt-bigodes");
    const usaManchas = getComputedStyle(gM).display !== "none", usaBigodes = getComputedStyle(gG).display !== "none";
    let modo = op.modo || A.Linha.modo(casa.clientWidth);
    let W = 0, H = 0, C = { x: 0, y: 0, kx: 1, ky: 1 };
    let mundo = new Map(), polar = new Map(), rot = 0, raizU = null;
    let aceso = { pes: new Set(), fios: new Set(), porLinha: [] }, sel = null, ultimoQuadro = "tudo";

    /* coordenadas no mundo (px com zoom 1) */
    function geometria() {
      mundo = new Map(); polar = new Map();
      const uDe = (n, id) => (id === D.raiz && raizU != null ? raizU : n.u) - L.u0;
      if (modo === "h") L.nos.forEach((n, id) => mundo.set(id, [(n.t - L.t0) * EA, uDe(n, id) * EU]));
      else if (modo === "v") L.nos.forEach((n, id) => mundo.set(id, [uDe(n, id) * EU, (n.t - L.t0) * EA]));
      else {
        const abre = Math.PI * 2 * 0.95, span = L.u1 - L.u0 || 1, tRef = L.t1 + 6;
        L.nos.forEach((n, id) => {
          const r = id === D.raiz ? 0 : Math.max(14, (tRef - n.t) * ER) * 1;
          const th = ((n.u - L.u0) / span - 0.5) * abre + rot;
          polar.set(id, [r, th]);
          mundo.set(id, [r * Math.sin(th), -r * Math.cos(th)]);
        });
        L.tRef = tRef;
      }
    }
    /* gira o anel para o caminho ficar em pé (perfil, direção c) */
    function girarPara(ids) {
      if (modo !== "r" || !ids.size) return;
      rot = 0; geometria();
      const pts = [...ids].map((id) => polar.get(id)).filter(Boolean);
      const longe = pts.reduce((m, p) => (p[0] > m[0] ? p : m), [0, 0]);
      // procura o giro em que o caminho fica mais em pé, com o mais antigo em cima
      let melhor = 0, nota = Infinity;
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2;
        if (-longe[0] * Math.cos(longe[1] + a) > -0.55 * longe[0]) continue;
        let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
        for (const [r, th] of pts) { const x = r * Math.sin(th + a), y = -r * Math.cos(th + a); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const n = (x1 - x0 + 40) / Math.max(1, y1 - y0);
        if (n < nota) { nota = n; melhor = a; }
      }
      rot = melhor;
      geometria();
    }
    /* elementos */
    let bolas = new Map(), nomes = new Map(), fios = [], manchas = [], bigodes = [], ocupado = [];
    function montar() {
      geometria();
      const cls = (id) => {
        const p = P[id], n = L.nos.get(id);
        return `bola c-${id === D.raiz ? "raiz" : p.c || "hipotese"} l-${A.linha(id) || "hoje"}${n.est ? " est" : ""} ch-${faixaChance(A.chance(id))}`;
      };
      gF.innerHTML = L.fios.map((f) => `<path class="fio c-${f.c}" data-k="${esc(f.f + ">" + f.p)}"/>`).join("");
      fios = [...gF.children].map((e, i) => ({ e, f: L.fios[i] }));
      const ordem = [...L.nos.keys()].sort((a, b) => (a === D.raiz) - (b === D.raiz));
      gB.innerHTML = ordem.map((id) => `<circle class="${cls(id)}" data-id="${esc(id)}"/>`).join("");
      // no perfil só os nomes acesos aparecem: os outros nem são criados
      const comNome = op.rotulos === "acesos" ? ordem.filter((id) => id === D.raiz || aceso.pes.has(id)) : ordem;
      gN.innerHTML = comNome.map((id) => `<text class="nome${id === D.raiz ? " n-raiz" : ""}" data-id="${esc(id)}">${esc(id === D.raiz ? A.nomeCurto(id) : nomeCurtoDe(P[id].n))}</text>`).join("");
      gM.innerHTML = usaManchas ? ordem.map((id) => `<circle class="mancha l-${A.linha(id) || "hoje"}"/>`).join("") : "";
      const comEst = ordem.filter((id) => L.nos.get(id).est);
      gG.innerHTML = usaBigodes ? comEst.map((id) => `<path class="bigode l-${A.linha(id) || "hoje"}" data-id="${esc(id)}"/>`).join("") : "";
      manchas = usaManchas ? [...gM.children].map((e, i) => [ordem[i], e]) : [];
      bigodes = usaBigodes ? [...gG.children].map((e) => [e.dataset.id, e]) : [];
      bolas = new Map([...gB.children].map((e) => [e.dataset.id, e]));
      nomes = new Map([...gN.children].map((e) => [e.dataset.id, e]));
      pintaAceso();
    }

    /* redesenho no zoom atual */
    const f1 = (v) => Math.round(v * 10) / 10;
    function desenha() {
      const { kx, ky } = C;
      const z = (id) => { const w = mundo.get(id); return [w[0] * kx, w[1] * ky]; };
      const raio = Math.max(3.6, Math.min(6.5, 2.2 + Math.sqrt(Math.min(kx, ky)) * 2.4));
      bolas.forEach((e, id) => {
        const [x, y] = z(id);
        e.setAttribute("cx", f1(x)); e.setAttribute("cy", f1(y));
        e.setAttribute("r", id === D.raiz ? raio * 1.7 : aceso.pes.has(id) || id === sel ? raio * 1.25 : raio);
      });
      // nomes
      const espaco = modo === "r" ? EU * 0.62 * kx : EU * (modo === "h" ? ky : kx);
      const todos = op.rotulos !== "acesos" && espaco >= 15;
      svg.classList.toggle("com-nomes", todos);
      const acesos = [];
      nomes.forEach((e, id) => {
        const [x, y] = z(id);
        const r = id === D.raiz ? raio * 1.7 : raio;
        const ligado = e.classList.contains("on") || id === D.raiz;
        const longo = aceso.pes.has(id) || id === sel || espaco >= 46;
        const txt = id === D.raiz ? A.nomeCurto(D.raiz) : longo ? nomeSemSufixo(P[id].n) : nomeCurtoDe(P[id].n);
        if (e.textContent !== txt) e.textContent = txt;
        e.classList.remove("esq", "meio", "ini", "oculto");
        if (modo === "h" && !ligado) { e.setAttribute("x", f1(x + r * 0.6)); e.setAttribute("y", f1(y - r - 3)); e.setAttribute("transform", `rotate(-38 ${f1(x + r * 0.6)} ${f1(y - r - 3)})`); }
        else { e.setAttribute("x", f1(x + r + 5)); e.setAttribute("y", f1(y)); e.removeAttribute("transform"); }
        if (ligado) acesos.push({ id, e, x: x + C.x, y: y + C.y, r, longo: txt, curto: id === D.raiz ? txt : nomeCurtoDe(P[id].n) });
      });
      if (acesos.length) arrumaNomes(acesos);
      manchas.forEach(([id, e]) => { const [x, y] = z(id); e.setAttribute("cx", f1(x)); e.setAttribute("cy", f1(y)); e.setAttribute("r", f1(Math.max(9, 7 * Math.sqrt(Math.min(kx, ky)) + 6))); });
      bigodes.forEach(([id, e]) => {
        const [x, y] = z(id), dt = 12;
        if (modo === "h") { const d = dt * EA * kx; e.setAttribute("d", `M${f1(x - d)} ${f1(y)}H${f1(x + d)}`); }
        else if (modo === "v") { const d = dt * EA * ky; e.setAttribute("d", `M${f1(x)} ${f1(y - d)}V${f1(y + d)}`); }
        else { const [rr, th] = polar.get(id), d = dt * ER; const a = (rr - d) * kx, b2 = (rr + d) * kx; e.setAttribute("d", `M${f1(a * Math.sin(th))} ${f1(-a * Math.cos(th))}L${f1(b2 * Math.sin(th))} ${f1(-b2 * Math.cos(th))}`); }
      });
      // fios
      const meioH = new Map();
      if (modo === "h") L.fios.forEach((f) => { const xp = mundo.get(f.p)[0] * kx; meioH.set(f.f, Math.max(meioH.get(f.f) ?? -Infinity, xp)); });
      fios.forEach(({ e, f }) => {
        const [x1, y1] = z(f.f), [x2, y2] = z(f.p);
        let d;
        if (modo === "h") {
          const xm = x1 - Math.max(6, (x1 - meioH.get(f.f)) * 0.42);
          const s = Math.sign(y2 - y1) || 1, r = Math.min(7, Math.abs(y2 - y1) / 2, Math.abs(x1 - xm) / 2);
          d = Math.abs(y2 - y1) < 0.6 ? `M${f1(x1)} ${f1(y1)}H${f1(x2)}` :
            `M${f1(x1)} ${f1(y1)}H${f1(xm + r)}Q${f1(xm)} ${f1(y1)} ${f1(xm)} ${f1(y1 + s * r)}V${f1(y2 - s * r)}Q${f1(xm)} ${f1(y2)} ${f1(xm - r)} ${f1(y2)}H${f1(x2)}`;
        } else if (modo === "v") {
          const ym = (y1 + y2) / 2;
          d = `M${f1(x1)} ${f1(y1)}C${f1(x1)} ${f1(ym)} ${f1(x2)} ${f1(ym)} ${f1(x2)} ${f1(y2)}`;
        } else {
          const [r1, a1] = polar.get(f.f), [r2, a2] = polar.get(f.p), rm = ((r1 + r2) / 2) * kx;
          const c1 = [rm * Math.sin(r1 === 0 ? a2 : a1), -rm * Math.cos(r1 === 0 ? a2 : a1)], c2 = [rm * Math.sin(a2), -rm * Math.cos(a2)];
          d = `M${f1(x1)} ${f1(y1)}C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(x2)} ${f1(y2)}`;
        }
        e.setAttribute("d", d);
      });
      regua();
      move();
    }
    /* nomes acesos sem encostar uns nos outros: tenta o lado de fora, depois o
       outro lado, depois o nome curto */
    function arrumaNomes(itens) {
      const caixas = itens.map((t) => [t.x - t.r - 1, t.y - t.r - 1, t.x + t.r + 1, t.y + t.r + 1]);
      caixas.push([W - 64, H - 118, W, H]); // botões de aproximar e afastar, no canto de baixo à direita
      const sobra = (b) => caixas.reduce((s, c) => s + Math.max(0, Math.min(b[2], c[2]) - Math.max(b[0], c[0])) * Math.max(0, Math.min(b[3], c[3]) - Math.max(b[1], c[1])), 0);
      const mede = (e, txt) => { if (e.textContent !== txt) e.textContent = txt; try { return e.getComputedTextLength(); } catch (x) { return txt.length * 7; } };
      // prioridade: quem foi escolhido, Davi, os pontos onde as linhas se separam; o resto só se couber
      const nPais = new Map(), nFilhos = new Map();
      aceso.fios.forEach((k) => { const [f, p] = k.split(">"); nPais.set(f, (nPais.get(f) || 0) + 1); nFilhos.set(p, (nFilhos.get(p) || 0) + 1); });
      itens.forEach((t) => { t.prio = t.id === sel ? 0 : t.id === D.raiz ? 1 : (nPais.get(t.id) || 0) > 1 || (nFilhos.get(t.id) || 0) > 1 ? 2 : 3; });
      const ordem = itens.slice().sort((a, b) => a.prio - b.prio || a.y - b.y);
      ordem.forEach((t) => {
        const viz = itens.filter((o) => o !== t && Math.abs(o.y - t.y) < 26 && Math.abs(o.x - t.x) < 300 && Math.abs(o.x - t.x) > 2);
        const opcoes = [];
        for (const txt of [t.longo, t.curto]) {
          const w = mede(t.e, txt);
          if (modo === "h") {
            for (const v of ["cima", "baixo"]) {
              const y0 = v === "cima" ? t.y - t.r - 19 : t.y + t.r + 4;
              opcoes.push({ txt, lado: v, ancora: "meio", b: [t.x - w / 2, y0, t.x + w / 2, y0 + 15] });
              opcoes.push({ txt, lado: v, ancora: "ini", b: [t.x - 4, y0, t.x - 4 + w, y0 + 15] });
              opcoes.push({ txt, lado: v, ancora: "fim", b: [t.x + 4 - w, y0, t.x + 4, y0 + 15] });
            }
          } else {
            const dir = { txt, lado: "dir", b: [t.x + t.r + 4, t.y - 8, t.x + t.r + 6 + w, t.y + 8] };
            const esq = { txt, lado: "esq", b: [t.x - t.r - 6 - w, t.y - 8, t.x - t.r - 4, t.y + 8] };
            const prefEsq = viz.some((o) => o.x > t.x) && !viz.some((o) => o.x < t.x);
            opcoes.push(...(prefEsq ? [esq, dir] : [dir, esq]));
          }
        }
        const cabe = (o) => o.b[0] > 2 && o.b[2] < W - 2 && o.b[1] > 2 && o.b[3] < H - 2;
        let melhor = opcoes.find((o) => cabe(o) && sobra(o.b) === 0);
        if (!melhor && t.prio === 3) { t.e.classList.add("oculto"); return; }
        if (!melhor) melhor = opcoes.filter(cabe).sort((a, b) => sobra(a.b) - sobra(b.b))[0] || opcoes[0];
        mede(t.e, melhor.txt);
        const zx = t.x - C.x, zy = t.y - C.y;
        if (melhor.lado === "esq") { t.e.classList.add("esq"); t.e.setAttribute("x", f1(zx - t.r - 5)); t.e.setAttribute("y", f1(zy)); }
        else if (melhor.lado === "dir") { t.e.setAttribute("x", f1(zx + t.r + 5)); t.e.setAttribute("y", f1(zy)); }
        else {
          t.e.classList.add(melhor.ancora === "meio" ? "meio" : melhor.ancora === "fim" ? "esq" : "ini");
          t.e.setAttribute("x", f1(melhor.ancora === "meio" ? zx : melhor.ancora === "ini" ? zx - 4 : zx + 4));
          t.e.setAttribute("y", f1(melhor.lado === "cima" ? zy - t.r - 7 : zy + t.r + 16));
        }
        caixas.push(melhor.b);
      });
      ocupado = caixas.map((b) => [b[0] - C.x, b[1] - C.y, b[2] - C.x, b[3] - C.y]);
    }
    /* os anos */
    const passoAnos = (pxAno) => [10, 25, 50, 100, 200].find((p) => p * pxAno >= 58) || 200;
    function regua() {
      const linhas = [];
      if (modo === "r") {
        const k = C.kx, p = passoAnos(ER * k);
        for (let y = Math.ceil((L.t0 - 10) / p) * p; y <= L.t1; y += p) {
          const r = (L.tRef - y) * ER * k;
          if (r > 6) linhas.push(`<circle class="anel${y % 100 === 0 ? " seculo" : ""}" r="${f1(r)}" data-ano="${y}"/>`);
        }
      } else {
        const k = modo === "h" ? C.kx : C.ky, p = passoAnos(EA * k);
        const ext = (modo === "h" ? (L.u1 - L.u0) * EU * C.ky : (L.u1 - L.u0) * EU * C.kx);
        for (let y = Math.ceil(L.t0 / p) * p; y <= L.t1 + p / 2; y += p) {
          const q = (y - L.t0) * EA * k;
          linhas.push(modo === "h" ? `<path class="ano-linha${y % 100 === 0 ? " seculo" : ""}" d="M${f1(q)} -40V${f1(ext + 40)}" data-ano="${y}"/>`
            : `<path class="ano-linha${y % 100 === 0 ? " seculo" : ""}" d="M-40 ${f1(q)}H${f1(ext + 40)}" data-ano="${y}"/>`);
        }
      }
      gR.innerHTML = linhas.join("");
    }
    /* rótulos dos anos presos à borda da tela */
    function eixo() {
      const t = [];
      // ano que cairia em cima de um nome aceso não aparece
      const livre = (x0, y0, x1, y1) => !ocupado.some((c) => x0 < c[2] + C.x && x1 > c[0] + C.x && y0 < c[3] + C.y && y1 > c[1] + C.y);
      gR.querySelectorAll("[data-ano]").forEach((e) => {
        const y = +e.dataset.ano;
        if (modo === "h") { const x = (y - L.t0) * EA * C.kx + C.x; if (x > 20 && x < W - 20 && livre(x - 18, 6, x + 18, 22)) t.push(`<text class="ano" x="${f1(x)}" y="18">${y}</text>`); }
        else if (modo === "v") { const yy = (y - L.t0) * EA * C.ky + C.y; if (yy > 12 && yy < H - 8 && livre(8, yy - 18, 48, yy - 2)) t.push(`<text class="ano" x="10" y="${f1(yy - 5)}">${y}</text>`); }
        else {
          const r = (L.tRef - y) * ER * C.kx, a = -0.62, xx = C.x + r * Math.sin(a), yy = C.y - r * Math.cos(a);
          if (yy > 14 && yy < H - 6 && xx > 30 && xx < W - 4 && livre(xx - 36, yy - 15, xx, yy)) t.push(`<text class="ano anel-ano" x="${f1(xx - 3)}" y="${f1(yy - 3)}">${y}</text>`);
        }
      });
      gE.innerHTML = t.join("");
    }
    function move() { cam.setAttribute("transform", `translate(${f1(C.x)} ${f1(C.y)})`); eixo(); }

    /* enquadrar */
    function caixa(ids) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      (ids || mundo.keys()).forEach((id) => { const w = mundo.get(id); if (!w) return; x0 = Math.min(x0, w[0]); x1 = Math.max(x1, w[0]); y0 = Math.min(y0, w[1]); y1 = Math.max(y1, w[1]); });
      if (modo === "r" && !ids) { x0 = Math.min(x0, 0); x1 = Math.max(x1, 0); y0 = Math.min(y0, 0); y1 = Math.max(y1, 0); }
      return { x0, y0, x1, y1 };
    }
    function alvoDe(qual) {
      const ids = qual === "tudo" ? null : qual === "aceso" ? (aceso.pes.size ? aceso.pes : null) : qual;
      const b = caixa(ids);
      const so = ids && ids.size !== undefined ? ids.size : ids ? ids.length : 99;
      // margem: em cima para os anos, à direita para os nomes
      const estreito = W < 600;
      const mE = modo === "v" ? (estreito && ids ? 44 : 52) : ids && modo === "h" ? 70 : modo === "r" && ids && estreito ? 10 : 18, mT = modo === "h" ? 34 : 18;
      const mD = ids ? (modo === "h" ? 70 : modo === "r" && estreito ? 64 : estreito ? Math.min(170, W * 0.42) : Math.min(190, W * 0.3)) : modo === "h" ? 24 : 20;
      const mB = (typeof op.margemBaixo === "function" ? op.margemBaixo() : op.margemBaixo) ?? 18, mTop = modo === "h" && ids ? 44 : mT;
      const bw = Math.max(1, b.x1 - b.x0), bh = Math.max(1, b.y1 - b.y0);
      const aw = Math.max(40, W - mE - mD), ah = Math.max(40, H - mTop - mB);
      let kx = aw / bw, ky = ah / bh;
      if (modo === "r") kx = ky = Math.min(kx, ky, 3);
      else {
        // o eixo dos anos pode esticar sozinho, até um limite
        const kmax = ids ? 6 : 4;
        kx = Math.min(kx, kmax); ky = Math.min(ky, kmax);
        if (so < 3) { kx = ky = Math.min(kx, ky, 1.6); }
        const lim = ids ? (op.perfil ? 40 : 5) : 2.5;
        if (kx / ky > lim) kx = ky * lim; if (ky / kx > lim) ky = kx * lim;
      }
      return { kx, ky, x: mE + aw / 2 - ((b.x0 + b.x1) / 2) * kx, y: mTop + ah / 2 - ((b.y0 + b.y1) / 2) * ky };
    }
    let anim = 0;
    function enquadrar(qual = "tudo", anima = false) {
      ultimoQuadro = qual;
      if (!W) return;
      const alvo = alvoDe(qual);
      cancelAnimationFrame(anim);
      if (!anima || calmo()) { C = alvo; agenda(); return; }
      const de = { ...C }, t0 = performance.now();
      const passo = (t) => {
        const u = Math.min(1, (t - t0) / 380), v = 1 - (1 - u) ** 3;
        C = { x: de.x + (alvo.x - de.x) * v, y: de.y + (alvo.y - de.y) * v, kx: de.kx + (alvo.kx - de.kx) * v, ky: de.ky + (alvo.ky - de.ky) * v };
        desenha();
        if (u < 1) anim = requestAnimationFrame(passo);
      };
      anim = requestAnimationFrame(passo);
    }
    let pend = 0;
    const agenda = () => { if (!pend) pend = requestAnimationFrame(() => { pend = 0; desenha(); }); };
    function zoom(f, cx = W / 2, cy = H / 2) {
      const kmin = 0.08, kmax = 14;
      const nx = Math.min(kmax, Math.max(kmin, C.kx * f)), fx = nx / C.kx;
      const ny = Math.min(kmax, Math.max(kmin, C.ky * fx)), fy = ny / C.ky;
      C.x = cx - (cx - C.x) * fx; C.y = cy - (cy - C.y) * fy; C.kx = nx; C.ky = ny;
      agenda();
    }

    /* acender */
    function garanteNome(id) {
      if (nomes.has(id) || !L.nos.has(id)) return;
      const t = document.createElementNS(NS, "text");
      t.setAttribute("class", "nome"); t.dataset.id = id; t.textContent = nomeCurtoDe(P[id].n);
      gN.appendChild(t); nomes.set(id, t);
    }
    function pintaAceso() {
      aceso.pes.forEach(garanteNome);
      if (sel) garanteNome(sel);
      svg.classList.toggle("tem-aceso", aceso.pes.size > 0);
      bolas.forEach((e, id) => { e.classList.toggle("on", aceso.pes.has(id)); e.classList.toggle("sel", id === sel); });
      nomes.forEach((e, id) => e.classList.toggle("on", aceso.pes.has(id) || id === sel));
      fios.forEach(({ e, f }) => e.classList.toggle("on", aceso.fios.has(f.f + ">" + f.p)));
      // o que está aceso fica por cima
      aceso.pes.forEach((id) => { const b = bolas.get(id); if (b) gB.appendChild(b); });
      fios.forEach(({ e }) => { if (e.classList.contains("on")) gF.appendChild(e); });
    }
    let fixo = null;
    function acender(id, realce = false) {
      if (!realce) { fixo = id; sel = id; }
      const quem = id || fixo;
      anoFundo.textContent = quem && L.nos.has(quem) ? L.nos.get(quem).t : "";
      aceso = A.Linha.caminho(id);
      if (id && L.nos.has(id)) aceso.pes.add(id);
      if (op.perfil && !realce) {
        // no perfil, Davi fica embaixo do lado aceso; no meio da árvore, o caminho ficaria espremido
        const pais = [P[D.raiz].pai, P[D.raiz].mae].filter((x) => x && aceso.pes.has(x));
        const novo = pais.length === 1 ? L.nos.get(pais[0]).u + (L.nos.get(pais[0]).u < 0 ? 1.2 : -1.2) : null;
        if (novo !== raizU) { raizU = novo; geometria(); }
      }
      pintaAceso();
      if (W) agenda();
    }
    function destacarLinha(i) {
      fios.forEach(({ e, f }) => e.classList.toggle("forte", i != null && !!aceso.porLinha[i] && aceso.porLinha[i].fios.has(f.f + ">" + f.p)));
      bolas.forEach((e, id) => e.classList.toggle("forte", i != null && !!aceso.porLinha[i] && aceso.porLinha[i].ids.has(id)));
      svg.classList.toggle("tem-forte", i != null);
    }

    /* dica ao passar o mouse */
    function perto(cx, cy, raio) {
      let m = null, d = raio;
      mundo.forEach((w, id) => { const x = w[0] * C.kx + C.x, y = w[1] * C.ky + C.y, q = Math.hypot(x - cx, y - cy); if (q < d) { d = q; m = id; } });
      return m;
    }
    function mostraDica(id, x, y) {
      if (!id) { dica.hidden = true; return; }
      const p = P[id], n = L.nos.get(id), v = A.chance(id);
      dica.innerHTML = `<b>${esc(p.n)}</b><span>${esc(A.anos(p) || "sem data")}${n.sem ? " · ano estimado pela geração" : n.est ? " · ano estimado" : ""}</span>` +
        (v != null && id !== D.raiz ? `<span>${esc(A.chanceTxt(id))}${A.pct(v)}</span>` : "");
      dica.hidden = false;
      const w = dica.offsetWidth, h = dica.offsetHeight;
      dica.style.left = Math.max(6, Math.min(W - w - 6, x - w / 2)) + "px";
      dica.style.top = (y - h - 16 < 4 ? y + 16 : y - h - 16) + "px";
    }

    /* arrastar, aproximar, tocar */
    const toques = new Map();
    let arrasto = null, moveu = false;
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button,a")) return;
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (toques.size === 1) { moveu = false; arrasto = { x: e.clientX, y: e.clientY, cx: C.x, cy: C.y }; }
      dica.hidden = true;
    });
    el.addEventListener("pointermove", (e) => {
      if (!toques.has(e.pointerId)) {
        if (e.pointerType === "mouse" && !e.buttons) {
          const r = el.getBoundingClientRect(), id = perto(e.clientX - r.left, e.clientY - r.top, 16);
          mostraDica(id, e.clientX - r.left, e.clientY - r.top);
          el.style.cursor = id ? "pointer" : "";
          if (!op.perfil) { if (id) acender(id, true); else if (aceso.pes.size || fixo) acender(fixo, true); }
        }
        return;
      }
      const antes = toques.get(e.pointerId);
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (toques.size === 2) {
        const [a, b] = [...toques.values()];
        const outro = [...toques.entries()].find(([k]) => k !== e.pointerId)[1];
        const d0 = Math.hypot(antes.x - outro.x, antes.y - outro.y), d1 = Math.hypot(a.x - b.x, a.y - b.y);
        const r = el.getBoundingClientRect();
        if (d0 > 0) zoom(d1 / d0, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        C.x += (e.clientX - antes.x) / 2; C.y += (e.clientY - antes.y) / 2;
        moveu = true;
        return;
      }
      if (!arrasto) return;
      if (!moveu && Math.abs(e.clientX - arrasto.x) + Math.abs(e.clientY - arrasto.y) > 6) { moveu = true; el.classList.add("arrastando"); try { el.setPointerCapture(e.pointerId); } catch (x) {} }
      if (moveu) { C.x = arrasto.cx + e.clientX - arrasto.x; C.y = arrasto.cy + e.clientY - arrasto.y; move(); }
    });
    const solta = (e) => {
      const era = toques.has(e.pointerId);
      toques.delete(e.pointerId);
      if (toques.size === 1) { const [v] = toques.values(); arrasto = { x: v.x, y: v.y, cx: C.x, cy: C.y }; }
      if (toques.size) return;
      el.classList.remove("arrastando");
      if (era && !moveu && e.type === "pointerup") {
        const r = el.getBoundingClientRect(), id = perto(e.clientX - r.left, e.clientY - r.top, 24);
        if (id && op.aoTocar) op.aoTocar(id);
        // toque no vazio solta a pessoa escolhida (sem isso o caminho ficava aceso para sempre)
        else if (!id && op.aoVazio && (fixo || aceso.pes.size)) op.aoVazio();
      }
      arrasto = null;
    };
    el.addEventListener("pointerup", solta);
    el.addEventListener("pointercancel", solta);
    el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { dica.hidden = true; if (!op.perfil && !toques.size) acender(fixo, true); } });
    el.addEventListener("wheel", (e) => {
      if (op.perfil && !e.ctrlKey) return; // no perfil a roda continua rolando a página
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    /* teclado: setas movem, + e − aproximam, 0 mostra tudo, Enter escolhe a
       bolinha mais perto do centro */
    el.tabIndex = 0;
    el.setAttribute("role", "application");
    el.setAttribute("aria-roledescription", "linha do tempo");
    el.setAttribute("aria-label", op.perfil
      ? "Mapa do caminho até Davi. As setas seguem o caminho: para cima vão aos pais, para baixo aos filhos, até Davi, e para os lados passam para a outra linha. Enter abre a página da pessoa. Com Shift, as setas movem o desenho; mais e menos aproximam e zero enquadra o caminho de novo."
      : "Linha do tempo da família. Setas movem o desenho, as teclas mais e menos aproximam e afastam, zero mostra a árvore inteira e Enter escolhe a pessoa mais perto do centro. Com uma pessoa escolhida, as setas sem Shift percorrem o caminho dela até Davi.");
    const falado = document.createElement("p");
    falado.className = "sr"; falado.setAttribute("aria-live", "polite");
    el.appendChild(falado);
    /* foco do teclado andando pelo caminho aceso */
    let foco = null;
    const naTela = (id) => { const w = mundo.get(id); return [w[0] * C.kx + C.x, w[1] * C.ky + C.y]; };
    function focar(id) {
      foco = id;
      bolas.forEach((b, k) => b.classList.toggle("foco", k === id));
      if (!id) { dica.hidden = true; return; }
      let [x, y] = naTela(id);
      if (x < 30 || x > W - 30 || y < 30 || y > H - 30) { C.x += W / 2 - x; C.y += H / 2 - y; move(); [x, y] = naTela(id); }
      mostraDica(id, x, y);
      const p = P[id], v = A.chance(id);
      falado.textContent = `${p.n}, ${A.anos(p) || "sem data"}${v != null && id !== D.raiz ? `, ${A.chanceTxt(id)}${A.pct(v)}` : ""}.`;
    }
    const doCaminho = () => [...aceso.pes].filter((x) => L.nos.has(x)).sort((a, b) => L.nos.get(a).t - L.nos.get(b).t || L.nos.get(a).u - L.nos.get(b).u);
    function andar(tecla) {
      const lista = doCaminho();
      if (!lista.length) return false;
      if (!foco || !aceso.pes.has(foco)) { focar(sel && aceso.pes.has(sel) ? sel : lista[0]); return true; }
      if (tecla === "ArrowUp" || tecla === "ArrowDown") {
        // segue os fios acesos: para cima, os pais; para baixo, os filhos. Na bifurcação, o mais perto na tela
        const viz = [];
        aceso.fios.forEach((k) => { const [f, pa] = k.split(">"); if (tecla === "ArrowUp" && f === foco) viz.push(pa); if (tecla === "ArrowDown" && pa === foco) viz.push(f); });
        if (viz.length) { const x0 = naTela(foco)[0]; focar(viz.sort((a, b) => Math.abs(naTela(a)[0] - x0) - Math.abs(naTela(b)[0] - x0))[0]); }
      } else {
        // para o lado: a pessoa acesa mais perto naquele lado, de preferência da mesma época
        const [x0, y0] = naTela(foco), lado = tecla === "ArrowRight" ? 1 : -1;
        let melhor = null, nota = Infinity;
        const vizinho = new Set();
        aceso.fios.forEach((k) => { const [f, pa] = k.split(">"); if (f === foco) vizinho.add(pa); if (pa === foco) vizinho.add(f); });
        lista.forEach((k) => { if (k === foco || vizinho.has(k)) return; const [x, y] = naTela(k), dx = (x - x0) * lado; if (dx <= 4) return; const n = dx + Math.abs(y - y0) * 2.5; if (n < nota) { nota = n; melhor = k; } });
        if (melhor) focar(melhor);
      }
      return true;
    }
    el.addEventListener("focus", () => { if (aceso.pes.size && !foco && op.perfil) focar(sel && aceso.pes.has(sel) ? sel : doCaminho()[0]); });
    el.addEventListener("blur", () => { dica.hidden = true; });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && op.aoVazio && (fixo || aceso.pes.size)) { e.preventDefault(); op.aoVazio(); return; }
      if (/^Arrow/.test(e.key) && !e.shiftKey && aceso.pes.size && andar(e.key)) { e.preventDefault(); return; }
      if ((e.key === "Enter" || e.key === " ") && foco && aceso.pes.has(foco) && op.aoTocar) { e.preventDefault(); op.aoTocar(foco); return; }
      const passo = e.shiftKey ? 180 : 60;
      if (e.key === "ArrowLeft") C.x += passo; else if (e.key === "ArrowRight") C.x -= passo;
      else if (e.key === "ArrowUp") C.y += passo; else if (e.key === "ArrowDown") C.y -= passo;
      else if (e.key === "+" || e.key === "=") { zoom(1.25); e.preventDefault(); return; }
      else if (e.key === "-" || e.key === "_") { zoom(0.8); e.preventDefault(); return; }
      else if (e.key === "0") { enquadrar(aceso.pes.size && op.perfil ? "aceso" : "tudo", true); e.preventDefault(); return; }
      else if (e.key === "Enter" || e.key === " ") {
        const id = perto(W / 2, H / 2, Math.max(W, H));
        if (id && op.aoTocar) op.aoTocar(id);
        e.preventDefault(); return;
      } else return;
      e.preventDefault();
      move();
    });

    /* tamanho */
    function medir() {
      const r = el.getBoundingClientRect();
      const nw = Math.round(r.width), nh = Math.round(r.height);
      if (!nw || !nh || (nw === W && nh === H)) return false;
      W = nw; H = nh;
      svg.setAttribute("width", W); svg.setAttribute("height", H);
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      return true;
    }
    const ro = new ResizeObserver(() => {
      if (!document.body.contains(el)) { ro.disconnect(); return; }
      if (!medir()) return;
      const novo = op.modo || A.Linha.modo(casa.clientWidth);
      if (novo !== modo) { modo = novo; el.dataset.modo = modo; montar(); }
      enquadrar(ultimoQuadro);
    });
    el.dataset.modo = modo;
    montar();
    medir();
    ro.observe(el);

    return {
      el,
      get modo() { return modo; },
      acender, destacarLinha, zoom, enquadrar,
      /* leva a bolinha para a parte da tela que fica livre (no celular o painel cobre a metade de baixo) */
      mostrar: (id, livreAte = H) => {
        const w = mundo.get(id);
        if (!w || !W) return;
        const x = w[0] * C.kx + C.x, y = w[1] * C.ky + C.y;
        const alvoY = Math.min(livreAte * 0.45, livreAte - 40);
        if (y > livreAte - 30 || y < 20 || x < 20 || x > W - 20) {
          const de = { ...C }, dx = W / 2 - x, dy = alvoY - y, t0 = performance.now();
          if (calmo()) { C.x += dx; C.y += dy; move(); return; }
          const passo = (t) => { const u = Math.min(1, (t - t0) / 320), v = 1 - (1 - u) ** 3; C.x = de.x + dx * v; C.y = de.y + dy * v; move(); if (u < 1) requestAnimationFrame(passo); };
          requestAnimationFrame(passo);
        }
      },
      girarPara: (ids) => { if (modo !== "r") return; girarPara(ids); enquadrar(ultimoQuadro); },
      redesenhar: () => { montar(); enquadrar(ultimoQuadro); },
      /* redesenha na hora (sem esperar o próximo quadro), para a impressão */
      agora: () => {
        if (!medir() && !W) return;
        const novo = op.modo || A.Linha.modo(casa.clientWidth);
        if (novo !== modo) { modo = novo; el.dataset.modo = modo; montar(); if (aceso.pes.size) { acender(fixo); girarPara(aceso.pes); } }
        C = alvoDe(ultimoQuadro); desenha();
      },
    };
  };

  /* legenda da linha do tempo (mesmas classes do desenho) */
  A.Linha.chave = (porChance) => {
    const b = (cls) => `<svg viewBox="0 0 16 16" aria-hidden="true" class="lt-svg chave-bola"><circle cx="8" cy="8" r="5.2" class="bola ${cls}"/></svg>`;
    const base = porChance
      ? A.Linha.FAIXAS.map(([k, t]) => `<span>${b("c-confirmado l-hoje ch-" + k + " por-chance")}${t}</span>`).join("")
      : `<span>${b("c-confirmado l-hoje")}confirmado por registro</span><span>${b("c-provavel l-hoje")}provável</span><span>${b("c-hipotese l-hoje")}hipótese</span>`;
    const est = `<svg viewBox="0 0 16 16" aria-hidden="true" class="lt-svg chave-bola"><g class="lt-bigodes"><path class="bigode" d="M0.5 8H15.5"/></g><circle cx="8" cy="8" r="5.2" class="bola c-confirmado l-hoje est"/></svg>`;
    return base + `<span>${est}ano estimado</span><span class="chave-dica">Os nomes aparecem ao aproximar.</span>`;
  };
  A.Linha.chaveRamos = () => ["pai-pai", "pai-mae", "mae-pai", "mae-mae"].map((l) => {
    const ancora = { "pai-pai": 4, "pai-mae": 5, "mae-pai": 6, "mae-mae": 7 }[l];
    return `<span><span class="lado-marca" style="background:var(--l-${l})"></span>Linha de ${esc(nomeCurtoDe(P[AH[ancora]] ? P[AH[ancora]].n : l))}</span>`;
  }).join("");

  /* ======================================================================
     Bloco "Caminho até Davi" da página da pessoa
     ====================================================================== */
  const trilha = (ids, rot) => `<ol class="trilha" aria-label="${esc(rot)}"><li><span class="rot">${esc(rot)}</span></li>` +
    ids.map((pid, i) => {
      const cls = i > 0 ? ` class="c-${certDoElo(pid, ids[i - 1]) || "hipotese"}"` : ' class="c-sem"';
      return i === 0 ? `<li${cls}><span class="eu">${esc(P[pid].n)}</span></li>` : `<li${cls}><a href="#/pessoa/${encodeURIComponent(pid)}">${esc(P[pid].n)}</a></li>`;
    }).join("") + `</ol>`;
  const NUM = ["", "uma", "duas", "três", "quatro", "cinco", "seis"];

  A.Linha.blocoPerfil = (id) => {
    const p = P[id], raizNome = A.nomeCurto(D.raiz), ehRaiz = id === D.raiz;
    const nl = A.Linha.naLinha(id);
    const ls = A.linhas(id), marcos = A.marcoDaLinha(ls);
    let txt = "", trilhas = "";
    if (ehRaiz) {
      txt = `<h2 id="caminho-t">Linha do tempo</h2><p class="chance-explica">Cada bolinha representa um antepassado, posicionado pelo ano de nascimento e ligado aos pais. A seleção de uma bolinha abre a página da pessoa.</p>`;
    } else if (p.a) {
      const v = A.chance(id);
      txt = `<h2 id="caminho-t">Caminho até ${esc(raizNome)}</h2>
        <p class="chance"><span>${esc(A.chanceTxt(id))}</span><b>${A.pct(v)}</b></p>
        <p class="chance-explica">A chance é calculada pela multiplicação da certeza de cada ligação do caminho: 98% para registro lido, 75% para indício forte e 45% para ligação que consta apenas de árvore da internet.</p>`;
      if (ls.length > 1) {
        txt += `<p class="chance-explica">Há ${NUM[ls.length] || ls.length} linhas de ${esc(A.aposto(p.n))} até ${esc(raizNome)}. Como basta que uma delas esteja correta, a chance total é maior que a de cada linha isoladamente.</p>
          <ul class="chance-linhas">${ls.map((ln, i) => `<li><button type="button" data-linha="${i}" aria-pressed="false"><span class="num-linha">${i + 1}</span><span>Linha ${i + 1}${marcos[i] ? `, por ${esc(P[marcos[i]].n)}` : ""}</span><b>${A.pct(ln.v)}</b></button></li>`).join("")}</ul>`;
        trilhas = ls.map((ln, i) => trilha(ln.ids, `Linha ${i + 1}:`)).join("");
      } else if (ls.length === 1) trilhas = trilha(ls[0].ids, `Até ${raizNome}:`);
    } else if (nl) {
      txt = `<h2 id="caminho-t">Parentesco com ${esc(raizNome)}</h2>
        <p class="chance-explica">O mapa mostra a ligação de ${esc(A.primeiroNome(p.n))} com ${esc(raizNome)} pelos antepassados em comum. Como parente de hoje, ${esc(A.primeiroNome(p.n))} não entra no cálculo da chance, que se aplica apenas aos antepassados.</p>`;
    } else {
      const rel = A.Linha.parenteNaLinha(id);
      txt = `<h2 id="caminho-t">Parentesco com ${esc(raizNome)}</h2>
        <p class="chance-explica">${esc(A.aposto(p.n))} não é parente de sangue de ${esc(raizNome)} e por isso não aparece na linha do tempo.${rel ? ` O mapa mostra o caminho de <a href="#/pessoa/${encodeURIComponent(rel)}">${esc(P[rel].n)}</a>.` : ""}</p>`;
    }
    return `<section class="caminho" aria-labelledby="caminho-t">
      <div class="caminho-txt">${txt}</div>
      <div class="caminho-col"><div class="caminho-mapa">
        <div class="mapa-casa" id="mapa-caminho"></div>
        <div class="zoom-ctl"><button class="ico" data-mz="1.3" aria-label="Aproximar">${A.ICO.mais}</button><button class="ico" data-mz="0.77" aria-label="Afastar">${A.ICO.menos}</button></div>
        </div><div class="mapa-acoes">${ehRaiz ? "" : `<button class="btn" type="button" data-mapa="tudo">Ver a árvore inteira</button>`}<a class="btn" href="#/arvore/tempo/${encodeURIComponent(nl ? id : A.Linha.parenteNaLinha(id) || D.raiz)}">Abrir na linha do tempo</a></div>
      </div>
      ${trilhas ? `<div class="caminho-trilhas">${trilhas}</div>` : ""}
    </section>`;
  };

  A.Linha.ligaPerfil = (raiz, id) => {
    const casa = raiz.querySelector("#mapa-caminho");
    if (!casa) return null;
    const lt = A.Linha.criar(casa, { perfil: true, rotulos: "acesos", aoTocar: (x) => A.irPessoa(x), margemBaixo: 16 });
    const alvo = A.Linha.naLinha(id) ? id : A.Linha.parenteNaLinha(id);
    if (alvo && alvo !== D.raiz) {
      lt.acender(alvo);
      lt.girarPara(A.Linha.caminho(alvo).pes);
      lt.enquadrar("aceso");
    } else lt.enquadrar("tudo");
    // impressão: o mapa toma o tamanho do papel e enquadra o caminho de novo
    const imprime = (sim) => {
      if (!document.body.contains(casa)) { removeEventListener("beforeprint", antes); removeEventListener("afterprint", depois); mq.removeEventListener("change", troca); return; }
      document.documentElement.classList.toggle("imprimindo", sim);
      lt.agora();
    };
    const antes = () => imprime(true), depois = () => imprime(false), mq = matchMedia("print"), troca = (e) => imprime(e.matches);
    addEventListener("beforeprint", antes); addEventListener("afterprint", depois); mq.addEventListener("change", troca);
    let tudo = false;
    raiz.querySelector(".caminho").addEventListener("click", (e) => {
      const z = e.target.closest("[data-mz]");
      if (z) lt.zoom(+z.dataset.mz);
      const m = e.target.closest("[data-mapa]");
      if (m) { tudo = !tudo; m.textContent = tudo ? "Ver só o caminho" : "Ver a árvore inteira"; lt.enquadrar(tudo ? "tudo" : "aceso", true); }
      const b = e.target.closest("[data-linha]");
      if (b) {
        const on = b.getAttribute("aria-pressed") !== "true";
        raiz.querySelectorAll("[data-linha]").forEach((x) => x.setAttribute("aria-pressed", x === b && on));
        lt.destacarLinha(on ? +b.dataset.linha : null);
      }
    });
    return lt;
  };
})();
