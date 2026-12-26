/* Rotas e páginas. Cada rota é um endereço com # (funciona no GitHub Pages
   e abrindo o index.html direto do computador). */
(function () {
  "use strict";
  const A = window.A, D = A.D, P = A.P, esc = A.esc;
  const main = document.getElementById("conteudo");
  const S = D.stats;
  const ramoPorId = A.semHeranca(Object.fromEntries(D.ramos.map((r) => [r.id, r])));
  const ano = (s) => +((s || "").match(/\d{4}/) || [0])[0] || null;
  let primeira = true;

  const titulo = (t) => { document.title = t ? `${t} · Árvore da família` : "Árvore da família Gaborim Fernandes Pereira"; };
  const largura = () => document.documentElement.clientWidth;

  /* ---------- peças ---------- */
  const barraProva = () => {
    const e = S.elos, tot = e.confirmado + e.provavel + e.hipotese;
    const pct = (v) => (100 * v / tot).toFixed(1) + "%";
    return `<div class="prova">
      <div class="barra" role="img" aria-label="${e.confirmado} ligações confirmadas por registro, ${e.provavel} prováveis e ${e.hipotese} hipóteses">
        <span class="b-confirmado" style="width:${pct(e.confirmado)}"></span><span class="b-provavel" style="width:${pct(e.provavel)}"></span><span class="b-hipotese" style="width:${pct(e.hipotese)}"></span></div>
      <div class="legenda"><span class="cert" data-c="confirmado"><b>${e.confirmado}</b>&nbsp;confirmadas por registro</span>
        <span class="cert" data-c="provavel"><b>${e.provavel}</b>&nbsp;prováveis</span>
        <span class="cert" data-c="hipotese"><b>${e.hipotese}</b>&nbsp;hipóteses</span></div></div>`;
  };
  const corRamo = (r) => {
    const conta = {};
    r.pessoas.forEach((id) => { const l = A.linha(id); if (l) conta[l] = (conta[l] || 0) + 1; });
    const l = Object.entries(conta).sort((a, b) => b[1] - a[1])[0];
    return l ? `var(--l-${l[0]})` : "var(--capa)";
  };
  const cartaoRamo = (r) => {
    const anos = r.pessoas.map((id) => ano(P[id].nasc)).filter(Boolean);
    const desde = anos.length ? Math.min(...anos) : null;
    return `<a class="cartao" href="#/ramo/${r.id}" style="border-top:5px solid ${corRamo(r)}">
      <h4>${esc(r.nome)}</h4>${r.texto ? `<p>${esc(r.texto)}</p>` : ""}
      <span class="dado">${r.pessoas.length} ${r.pessoas.length === 1 ? "pessoa" : "pessoas"}${desde ? ` · desde ${desde}` : ""}</span></a>`;
  };
  const gruposRamos = (comHoje) => {
    const g = [["pai", "Lado do pai"], ["mae", "Lado da mãe"]];
    if (comHoje) g.unshift(["hoje", "Família de hoje"]);
    return g.map(([lado, rot]) => {
      const rs = D.ramos.filter((r) => r.lado === lado);
      if (!rs.length) return "";
      const cor = lado === "pai" ? "var(--l-pai-pai)" : lado === "mae" ? "var(--l-mae-mae)" : "var(--capa)";
      return `<div class="ramos-grupo"><h3><span class="lado-marca" style="background:${cor}"></span>${rot}</h3>
        <div class="cartoes">${rs.map(cartaoRamo).join("")}</div></div>`;
    }).join("");
  };
  const galeria = (fotos) => `<div class="galeria">${fotos.map((f, i) => `<figure class="foto">
      <button data-foto="${i}" aria-label="Ampliar a foto${f.legenda ? ": " + esc(f.legenda) : ""}">${A.picture(f, "media", f.legenda || "Foto da família")}</button>
      <figcaption>${esc(f.legenda || "")}${f.ano ? ` <span class="dado">${esc(f.ano)}</span>` : ""}
        ${(f.pessoas || []).length ? `<br>${f.pessoas.map((id) => `<a href="#/pessoa/${encodeURIComponent(id)}">${esc(P[id].n)}</a>`).join(", ")}` : ""}</figcaption></figure>`).join("")}</div>`;
  const ligaVisor = (raiz, fotos) => {
    raiz.addEventListener("click", (e) => {
      const b = e.target.closest("[data-foto]");
      if (!b) return;
      const f = fotos[+b.dataset.foto];
      const v = document.createElement("div");
      v.className = "visor"; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", f.legenda || "Foto");
      v.innerHTML = `<div class="cab"><button class="ico" aria-label="Fechar a foto" style="color:#fff">${A.ICO.fechar}</button></div>
        <div class="fig">${A.picture(f, "grande", f.legenda || "Foto da família").replace('loading="lazy"', "")}</div>
        <p>${esc(f.legenda || "")}${f.ano ? " · " + esc(f.ano) : ""}${f.credito ? ` · ${esc(f.credito)}` : ""}</p>`;
      const fecha = () => { A.prende(v, false); v.remove(); document.removeEventListener("keydown", tecla); b.focus(); };
      const tecla = (ev) => { if (ev.key === "Escape") fecha(); };
      v.addEventListener("click", (ev) => { if (ev.target.closest("button") || ev.target === v || ev.target.classList.contains("fig")) fecha(); });
      document.addEventListener("keydown", tecla);
      document.body.appendChild(v);
      A.prende(v, true);
      v.querySelector("button").focus();
    });
  };

  /* ---------- início ---------- */
  function inicio() {
    titulo("");
    const chegadas = D.chegadas.slice().sort((a, b) => (a.anos[0] || 0) - (b.anos[0] || 0));
    const anosC = chegadas.flatMap((c) => c.anos);
    const resolve = D.resolve_html || "";
    main.innerHTML = `
    <section class="abertura"><div class="miolo">
      <div>
        <h1>Família Gaborim Fernandes Pereira</h1>
        <p class="resumo">${S.antepassados} antepassados em até ${S.geracoes} gerações e ${S.parentes} parentes de hoje. Cada ligação entre pais e filhos tem fonte e grau de certeza.</p>
        <div class="busca" role="search" aria-label="Busca da capa">
          <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <label class="sr" for="busca-capa">Procurar um nome</label>
          <input id="busca-capa" type="search" placeholder="Procurar um nome" autocomplete="off" spellcheck="false"></div>
        ${barraProva()}
        <div class="acoes"><a class="btn cheio" href="#/arvore">Abrir a árvore</a><a class="btn" href="#/pessoas">Ver todas as pessoas</a></div>
      </div>
      <div class="leque-casa"><div id="leque-capa"></div><p class="dica mudo">Selecione um nome para abrir a página da pessoa.</p></div>
    </div></section>

    ${chegadas.length ? `<section class="faixa"><div class="miolo">
      <div class="cab-secao"><h2>Chegada ao Brasil</h2><p class="mudo">Imigrantes de Portugal e da Itália, de ${Math.min(...anosC)} a ${Math.max(...anosC)}. Os outros ramos estão no Brasil desde o período colonial.</p></div>
      <ol class="chegadas">${chegadas.map((c) => `<li><span class="ano">${c.quando.startsWith("entre") && c.anos.length > 1 ? c.anos[0] + "–" + String(c.anos[1]).slice(2) : c.quando.startsWith("até") ? "até " + c.anos[0] : c.anos[0] || ""}</span>
        <a href="#/historia/chegada/${c.ancora}">${esc(c.familias)}</a></li>`).join("")}</ol>
      <p style="margin-top:20px"><a class="voltar" href="#/historia/chegada">Ler como cada família chegou</a></p>
    </div></section>` : ""}

    <section class="secao"><div class="miolo">
      <div class="cab-secao"><h2>Ramos</h2><p class="mudo">Cada ramo reúne os antepassados de um sobrenome e usa a mesma cor do leque.</p></div>
      ${gruposRamos(false)}
    </div></section>

    ${D.fotos.length ? `<section class="secao"><div class="miolo">
      <div class="cab-secao"><h2>Fotos</h2><a href="#/fotos">Ver todas as fotos</a></div>${galeria(D.fotos.slice(-8).reverse())}</div></section>` : ""}

    ${resolve ? `<section class="secao falta-curta"><div class="miolo">
      <div class="cab-secao"><h2>Dúvidas que a família pode esclarecer</h2><p class="mudo">Estas dúvidas podem ser esclarecidas por um documento ou pela lembrança de alguém da família.</p></div>
      ${resolve}<p style="margin-top:22px"><a class="btn" href="#/falta">Ver tudo o que falta descobrir</a></p></div></section>` : ""}`;
    A.ligaBusca(document.getElementById("busca-capa"), (id) => A.irPessoa(id));
    const pinta = () => A.Arvore.leque(document.getElementById("leque-capa"), D.raiz, {
      geracoes: largura() < 520 ? 4 : largura() < 1100 ? 5 : 6, aoEscolher: (id) => A.irPessoa(id) });
    pinta();
    redesenho = pinta;
    if (D.fotos.length) ligaVisor(main, D.fotos.slice(-8).reverse());
  }

  /* ---------- árvore ---------- */
  let arvoreViva = null;
  function arvore(partes) {
    const modo = ["tempo", "caixas", "familia", "leque"].includes(partes[0]) ? partes[0] : E ? "leque" : "tempo";
    // id antigo de ficha renomeada abre a pessoa certa também na árvore, não Davi
    const pedido = partes[1] && !P[partes[1]] && D.apelidos[partes[1]] ? D.apelidos[partes[1]] : partes[1];
    const alvo = pedido && P[pedido] ? pedido : D.raiz;
    titulo("Árvore");
    main.innerHTML = `<div class="arvore-pag">
      <div class="barra-arvore"><h1>${E ? "Árvore da família" : "Árvore"}</h1>
        <div class="seg" role="group" aria-label="Desenho da árvore">
          ${E ? `<button data-modo="leque">Leque</button><button data-modo="caixas">Antepassados</button><button data-modo="familia">Família</button><button data-modo="tempo">Linha do tempo</button>`
            : `<button data-modo="tempo">Linha do tempo</button><button data-modo="caixas">Antepassados</button><button data-modo="familia">Família</button><button data-modo="leque">Leque</button>`}</div>
        <div class="direita"></div></div>
      <div class="palco-casa"><div class="palco" id="palco" tabindex="-1"></div><aside class="painel" id="painel" hidden aria-label="Pessoa escolhida"></aside></div>
      <div class="chave" id="chave"></div></div>`;
    let palco = document.getElementById("palco");
    const painel = document.getElementById("painel");
    const st = { modo, sel: alvo, centro: alvo, geracoes: largura() < 520 ? 4 : largura() < 1100 ? 5 : 6, cx: null, lt: null, cor: "ramo" };
    const url = () => history.replaceState(null, "", `#/arvore/${st.modo}/${encodeURIComponent(st.sel)}`);

    const chave = () => {
      const fio = (cls, d) => `<svg viewBox="0 0 30 6" aria-hidden="true"><line x1="0" y1="3" x2="30" y2="3" ${d}/></svg>`;
      if (st.modo === "tempo") {
        const porChance = st.cor === "chance";
        document.getElementById("chave").innerHTML = (document.documentElement.dataset.direcao === "c"
          ? `<span class="chave-cor" role="group" aria-label="Cor das bolinhas"><button data-cor="ramo" aria-pressed="${!porChance}">Cor por linha dos avós</button><button data-cor="chance" aria-pressed="${porChance}">Cor por chance</button></span>` : "") +
          (porChance ? "" : A.Linha.chaveRamos()) + A.Linha.chave(porChance) + (E ? `<span class="chave-dica">Clique fora das bolinhas, ou aperte Esc, para apagar o caminho.</span>` : "");
        return;
      }
      document.getElementById("chave").innerHTML = st.modo === "leque"
        ? `<span>${A.certChip("confirmado", "Cor forte: confirmado por registro")}</span><span>${A.certChip("provavel", E ? "Cor mais fraca: provável" : "Cor clara: provável")}</span><span>${A.certChip("hipotese", "Quase sem cor: hipótese")}</span><span>Ponto na borda: há gerações além das mostradas</span>`
        : st.modo === "caixas"
          ? `<span>${fio("", "")} confirmado por registro</span><span>${fio("", 'stroke-dasharray="7 5"')} provável</span><span>${fio("", 'stroke-dasharray="1.5 4.5" stroke-linecap="round"')} hipótese</span><span>c.: cerca de</span>`
          : `<span>Selecione uma pessoa para colocá-la no centro.</span><span>${A.certChip("confirmado")}</span><span>${A.certChip("provavel")}</span><span>${A.certChip("hipotese")}</span>`;
    };
    const acoesPainel = (id) => {
      const b = [];
      if (st.modo !== "familia") b.push(`<button class="btn" data-acao="familia">Ver a família</button>`);
      if (st.modo !== "leque") b.push(`<button class="btn" data-acao="leque">Leque desta pessoa</button>`);
      if (st.modo !== "caixas" && P[id].a) b.push(`<button class="btn" data-acao="caixas">Ver em Antepassados</button>`);
      if (st.modo !== "tempo" && A.Linha.naLinha(id)) b.push(`<button class="btn" data-acao="tempo">Ver na linha do tempo</button>`);
      b.push(`<button class="btn" data-acao="link">${A.ICO.link}Copiar link</button>`);
      return b.join("");
    };
    const mostraPainel = (id) => { A.Arvore.painel(painel, id, acoesPainel(id)); };
    painel.addEventListener("click", (e) => {
      if (e.target.closest("[data-fechar]")) { painel.hidden = true; return; }
      const s = e.target.closest("[data-sel]");
      if (s) { e.preventDefault(); escolhe(s.dataset.sel, true); return; }
      const a = e.target.closest("[data-acao]");
      if (!a) return;
      if (a.dataset.acao === "link") A.compartilhar(st.sel);
      else { st.centro = st.sel; troca(a.dataset.acao); }
    });

    function escolhe(id, mover) {
      st.sel = id;
      if (st.modo === "caixas") {
        if (mover) { if (!st.cx.mostrar(id)) { st.centro = id; troca("familia"); return; } }
      } else if (st.modo === "familia") { st.centro = id; desenha(); }
      else if (st.modo === "leque") { if (mover) st.centro = id; desenha(); }
      else if (st.modo === "tempo" && st.lt) st.lt.acender(A.Linha.naLinha(id) ? id : null);
      mostraPainel(id); url();
      if (st.modo === "tempo" && st.lt) {
        // no celular o painel sobe por cima da metade de baixo: a bolinha vai para a parte livre
        const r = palco.getBoundingClientRect(), pr = painel.getBoundingClientRect();
        const livre = largura() <= 860 && !painel.hidden ? Math.max(120, pr.top - r.top) : r.height;
        st.lt.mostrar(id, livre);
      }
    }
    // toque fora de qualquer bolinha: apaga o caminho e volta ao começo
    function solta() {
      if (!st.lt) return;
      st.sel = D.raiz; st.lt.acender(null);
      if (largura() <= 860) painel.hidden = true; else mostraPainel(D.raiz);
      url();
    }
    function desenha() {
      const dir = main.querySelector(".barra-arvore .direita");
      // palco novo a cada desenho: os toques de um desenho não ficam presos no outro
      const novo = palco.cloneNode(false);
      palco.replaceWith(novo); palco = novo;
      palco.style.cursor = "";
      st.lt = null;
      if (st.modo === "tempo") {
        palco.className = "palco palco-tempo" + (st.cor === "chance" ? " por-chance" : "");
        st.lt = A.Linha.criar(palco, { aoTocar: (id) => escolhe(id, false), aoVazio: solta, margemBaixo: 70 });
        palco.insertAdjacentHTML("beforeend", `<div class="zoom-ctl"><button class="ico" data-lz="1.3" aria-label="Aproximar">${A.ICO.mais}</button><button class="ico" data-lz="0.77" aria-label="Afastar">${A.ICO.menos}</button></div>
          <div class="acoes-palco"><button class="btn" data-x="tudo">Ver a árvore inteira</button></div>`);
        st.lt.acender(st.sel !== D.raiz && A.Linha.naLinha(st.sel) ? st.sel : null);
        st.lt.enquadrar("tudo");
        dir.innerHTML = "";
      } else if (st.modo === "caixas") {
        palco.className = "palco";
        st.cx = A.Arvore.caixas(palco, { sel: 1, aoEscolher: (id) => { st.sel = id; mostraPainel(id); url(); } });
        palco.insertAdjacentHTML("beforeend", `<div class="zoom-ctl"><button class="ico" data-z="1.25" aria-label="Aproximar">${A.ICO.mais}</button><button class="ico" data-z="0.8" aria-label="Afastar">${A.ICO.menos}</button></div>
          <div class="acoes-palco"><button class="btn" data-x="mais">Abrir mais uma geração</button><button class="btn" data-x="inicio">Voltar para ${esc(A.nomeCurto(D.raiz))}</button></div>`);
        st.cx.inicio();
        if (st.sel !== D.raiz && P[st.sel].a) st.cx.mostrar(st.sel);
        dir.innerHTML = "";
      } else if (st.modo === "familia") {
        palco.className = "palco sem-fundo";
        palco.style.cursor = "auto";
        A.Arvore.emVolta(palco, st.centro, (id) => escolhe(id, true));
      } else {
        palco.className = "palco";
        palco.style.cursor = "auto";
        palco.innerHTML = `<div class="leque-palco" id="lq"></div><div class="zoom-ctl"><button class="ico" data-g="1" aria-label="Mostrar mais gerações">${A.ICO.mais}</button><button class="ico" data-g="-1" aria-label="Mostrar menos gerações">${A.ICO.menos}</button></div>`;
        A.Arvore.leque(document.getElementById("lq"), st.centro, { geracoes: st.geracoes, sel: st.sel, aoEscolher: (id) => escolhe(id, false) });
        dir.innerHTML = st.centro !== D.raiz ? `<button class="btn" data-x="raiz">${A.ICO.centro}Voltar para ${esc(A.nomeCurto(D.raiz))}</button>` : "";
      }
    }
    function troca(m) {
      st.modo = m;
      main.querySelectorAll("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.modo === m));
      palco.style.cursor = "";
      desenha(); chave();
      if (st.sel && !painel.hidden) mostraPainel(st.sel);
      url();
    }
    main.querySelector(".seg").addEventListener("click", (e) => {
      const b = e.target.closest("[data-modo]");
      if (b) { st.centro = st.modo === "caixas" ? st.sel : st.centro; troca(b.dataset.modo); }
    });
    main.addEventListener("click", (e) => {
      const z = e.target.closest("[data-z]");
      if (z && st.cx) st.cx.zoom(+z.dataset.z);
      const lz = e.target.closest("[data-lz]");
      if (lz && st.lt) st.lt.zoom(+lz.dataset.lz);
      const cr = e.target.closest("[data-cor]");
      if (cr) { st.cor = cr.dataset.cor; palco.classList.toggle("por-chance", st.cor === "chance"); chave(); }
      const g = e.target.closest("[data-g]");
      if (g) { st.geracoes = Math.min(8, Math.max(2, st.geracoes + +g.dataset.g)); desenha(); }
      const x = e.target.closest("[data-x]");
      if (!x) return;
      if (x.dataset.x === "tudo" && st.lt) st.lt.enquadrar("tudo", true);
      if (x.dataset.x === "mais") { if (!st.cx.maisUma()) A.aviso("Todas as gerações conhecidas já estão abertas"); }
      if (x.dataset.x === "inicio") { st.cx.inicio(); st.sel = D.raiz; mostraPainel(D.raiz); url(); }
      if (x.dataset.x === "raiz") { st.centro = st.sel = D.raiz; desenha(); mostraPainel(D.raiz); url(); }
    });
    if (alvo !== D.raiz || largura() > 860) mostraPainel(st.sel); else painel.hidden = true;
    troca(modo);
    redesenho = () => { if (st.modo === "leque") desenha(); };
    arvoreViva = st;
  }

  /* ---------- curiosidades (direção E: o site é a árvore, e o resto vira curiosidade) ---------- */
  const E = document.documentElement.dataset.direcao === "e";
  const exato = (s) => !!s && /\d{4}/.test(s) && !/cerca|estimativa|antes|depois| ou |anos/.test(s);
  const semAc = (s) => A.semAcento(s).toLowerCase();
  const antepassados = () => Object.keys(P).filter((id) => P[id].a && P[id].a.length && id !== D.raiz);
  let _cur = null;
  const dadosCur = () => {
    if (_cur) return _cur;
    const ids = antepassados();
    const nomes = {}, grafia = {};
    ids.forEach((id) => { const f = A.primeiroNome(P[id].n), k = semAc(f); nomes[k] = (nomes[k] || 0) + 1; if (!grafia[k] || /[À-ú]/.test(f)) grafia[k] = f; });
    const vidas = ids.filter((id) => exato(P[id].nasc) && exato(P[id].morte)).map((id) => [id, ano(P[id].morte) - ano(P[id].nasc)]).sort((a, b) => b[1] - a[1]);
    const porGer = {};
    ids.concat(D.raiz).forEach((id) => (P[id].a || [1]).forEach((n) => { const g = Math.floor(Math.log2(n)); (porGer[g] = porGer[g] || new Set()).add(n); }));
    const comAno = ids.filter((id) => ano(P[id].nasc)).sort((a, b) => ano(P[a].nasc) - ano(P[b].nasc));
    const seculos = {};
    comAno.forEach((id) => { const s = Math.floor(ano(P[id].nasc) / 100) + 1; seculos[s] = (seculos[s] || 0) + 1; });
    const paises = {};
    D.lugares.forEach((l) => l.pessoas.forEach((id) => { if (P[id].a && l.pais) paises[l.pais] = (paises[l.pais] || 0) + 1; }));
    _cur = { ids, nomes: Object.entries(nomes).sort((a, b) => b[1] - a[1]).map(([k, n]) => [grafia[k], n]), nomesMap: nomes, vidas, porGer, comAno, seculos, paises,
      repetidos: ids.filter((id) => P[id].a.length > 1).sort((a, b) => P[a].g - P[b].g || P[b].a.length - P[a].a.length) };
    return _cur;
  };
  /* casais em que marido e mulher descendem dos mesmos antepassados */
  const GRAU = { 1: ["filho", "filha"], 2: ["neto", "neta"], 3: ["bisneto", "bisneta"], 4: ["trineto", "trineta"], 5: ["tetraneto", "tetraneta"], 6: ["pentaneto", "pentaneta"], 7: ["hexaneto", "hexaneta"] };
  const subir = (id) => { // distância até cada antepassado; h: só se chega lá passando por elo de hipótese
    const anda = (semHip) => { const m = new Map([[id, 0]]), fila = [id];
      while (fila.length) { const x = fila.shift(), px = P[x];
        [[px.pai, px.paiC], [px.mae, px.maeC]].forEach(([q, c]) => { if (q && P[q] && !m.has(q) && !(semHip && c === "hipotese")) { m.set(q, m.get(x) + 1); fila.push(q); } }); }
      return m; };
    const todos = anda(false), firmes = anda(true), m = new Map();
    todos.forEach((d, q) => m.set(q, { d, h: !firmes.has(q) }));
    return m;
  };
  const casaisParentes = () => {
    const vistos = new Set(), out = [];
    antepassados().concat(D.raiz).forEach((f) => {
      const p = P[f]; if (!p.pai || !p.mae || !P[p.pai] || !P[p.mae]) return;
      const k = p.pai + "|" + p.mae; if (vistos.has(k)) return; vistos.add(k);
      const a = subir(p.pai), b = subir(p.mae);
      const comuns = [...a.keys()].filter((x) => x !== p.pai && x !== p.mae && b.has(x));
      if (!comuns.length) return;
      const min = Math.min(...comuns.map((x) => a.get(x).d + b.get(x).d));
      const perto = comuns.filter((x) => a.get(x).d + b.get(x).d === min).slice(0, 2);
      out.push({ h: p.pai, w: p.mae, filho: f, perto, dh: a.get(perto[0]).d, dw: b.get(perto[0]).d, hip: perto.some((x) => a.get(x).h || b.get(x).h) });
    });
    return out.sort((x, y) => (P[x.filho].g || 0) - (P[y.filho].g || 0));
  };
  const fraseCasal = (c) => {
    const raizN = esc(A.nomeCurto(D.raiz)), dupla = listaE(c.perto.map(nomeLink));
    const quem = c.filho === D.raiz ? ` (os pais de ${raizN})` : "";
    const rel = GRAU[c.dh] && GRAU[c.dw]
      ? (c.dh === c.dw ? `os dois eram ${GRAU[c.dh][0]}s de ${dupla}` : `ele era ${GRAU[c.dh][0]} e ela ${GRAU[c.dw][1]} de ${dupla}`)
      : `os dois descendem de ${dupla}, ele ${c.dh} gerações abaixo e ela ${c.dw}`;
    return `<li><b>${nomeLink(c.h)} e ${nomeLink(c.w)}</b>${quem}: ${rel}.${c.hip && !c.todosHip ? ` <span class="mudo">O caminho passa por elos que ainda são hipótese.</span>` : ""}</li>`;
  };
  const verArvore = (id, txt) => `<a class="btn" href="#/arvore/leque/${encodeURIComponent(id)}">${esc(txt || "Ver no leque")}</a>`;
  const nomeLink = (id) => `<a href="#/pessoa/${encodeURIComponent(id)}">${esc(A.semAposto(P[id].n))}</a>`;
  const listaE = (arr) => arr.length < 2 ? arr.join("") : arr.slice(0, -1).join(", ") + " e " + arr[arr.length - 1];
  const barras = (linhas, max, rotulo) => `<ul class="barras" aria-label="${esc(rotulo)}">${linhas.map(([r, v, txt]) =>
    `<li><span class="rot">${esc(r)}</span><span class="trilho"><span style="width:${Math.max(1.5, 100 * v / max).toFixed(1)}%"></span></span><span class="val dado">${esc(txt || String(v))}</span></li>`).join("")}</ul>`;
  const ROM = (n) => [["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]].reduce((s, [l, v]) => { while (n >= v) { s += l; n -= v; } return s; }, "");
  const ORD = ["", "1.ª", "2.ª", "3.ª", "4.ª", "5.ª", "6.ª", "7.ª", "8.ª", "9.ª", "10.ª"];

  function curiosidades() {
    titulo("Curiosidades");
    const c = dadosCur(), raizN = A.nomeCurto(D.raiz);
    const antigo = c.comAno[0], pa = P[antigo];
    const rep = c.repetidos, maisVezes = rep.slice().sort((a, b) => P[b].a.length - P[a].a.length)[0];
    const [n1, n2, n3, n4, n5] = c.nomes;
    const longa = c.vidas[0], perto = c.vidas.filter(([id, v]) => v >= 90).sort((a, b) => P[a[0]].g - P[b[0]].g)[0];
    let completa = 0; for (let g = 1; g <= 20; g++) { if (c.porGer[g] && c.porGer[g].size === 2 ** g) completa = g; else break; }
    const gIncompleta = completa + 1, conhecidos = c.porGer[gIncompleta] ? c.porGer[gIncompleta].size : 0;
    const gers = []; for (let g = 1; g <= 10; g++) gers.push([`${ORD[g]} geração`, (c.porGer[g] ? c.porGer[g].size : 0) / 2 ** g, `${c.porGer[g] ? c.porGer[g].size : 0} de ${2 ** g}`]);
    const sec = Object.entries(c.seculos).sort((a, b) => a[0] - b[0]).filter(([s]) => +s < 21);
    const maxSec = Math.max(...sec.map((x) => x[1]));
    const paises = Object.entries(c.paises).sort((a, b) => b[1] - a[1]);
    const chegadas = D.chegadas.slice().sort((a, b) => (a.anos[0] || 0) - (b.anos[0] || 0));
    const lembrados = c.ids.filter((id) => P[id].lem).sort((a, b) => P[a].g - P[b].g);
    const anoRaiz = ano(P[D.raiz].nasc) || 2007;
    const antigoR = (id) => /^antigos/.test(P[id].r || "");
    const casais = casaisParentes();
    casais.forEach((c) => { c.todosHip = casais.every((x) => x.hip); });
    const repAntigos = rep.filter(antigoR).length;
    const secTop = sec.slice().sort((a, b) => b[1] - a[1])[0][0];
    const secAnt = c.comAno.filter((id) => Math.floor(ano(P[id].nasc) / 100) + 1 === +secTop && antigoR(id)).length;
    main.innerHTML = `<div class="pagina curiosidades"><div class="miolo">
      <h1>Curiosidades</h1>
      <p class="sub">Números e fatos tirados das fichas da árvore. Cada nome leva à página da pessoa.</p>
      <div class="cur-grade">
        <section class="cur cur-larga">
          <h2>O antepassado mais antigo</h2>
          <p class="cur-num dado">${exato(pa.nasc) ? "" : "c. "}${ano(pa.nasc)}</p>
          <p>${nomeLink(antigo)} nasceu em ${esc(A.cidade(pa) || pa.lugar || "")}${/Flandres/.test(pa.lugar || "") ? ", na Flandres" : ""}, ${exato(pa.nasc) ? "em" : "por volta de"} ${ano(pa.nasc)}, ${anoRaiz - ano(pa.nasc)} anos antes de ${esc(raizN)}, ${pa.g} gerações acima${pa.lem ? `. ${esc(pa.lem)}` : ""}.</p>
          ${pa.c === "hipotese" ? `<p class="mudo">A ligação com ${esc(raizN)} ainda é hipótese: passa por elos que nenhum registro confirmou.</p>` : ""}
          ${verArvore(antigo)}
        </section>
        <section class="cur">
          <h2>Quem aparece mais de uma vez</h2>
          <p class="cur-num dado">${rep.length}</p>
          <p>É o número de pessoas que ocupam mais de um lugar na árvore, porque dois antepassados de ${esc(raizN)} eram parentes entre si.${repAntigos === rep.length ? " Todas são das famílias antigas de São Paulo e de Minas." : repAntigos * 2 > rep.length ? ` ${repAntigos} delas são das famílias antigas de São Paulo e de Minas.` : ""} ${nomeLink(maisVezes)} aparece ${P[maisVezes].a.length} vezes.</p>
          <p class="mudo">Outros: ${listaE(rep.filter((id, i, arr) => id !== maisVezes && arr.findIndex((x) => A.semAposto(P[x].n) === A.semAposto(P[id].n)) === i).slice(0, 4).map(nomeLink))}.</p>
        </section>
        <section class="cur">
          <h2>O nome que mais se repete</h2>
          <p class="cur-num dado">${n1[1]}</p>
          <p>É o número de ${/a$/.test(semAc(n1[0])) ? "antepassadas" : "antepassados"} chamad${/a$/.test(semAc(n1[0])) ? "as" : "os"} ${esc(n1[0])}. Depois vêm ${esc(n2[0])} (${n2[1]}), ${esc(n3[0])} (${n3[1]}), ${esc(n4[0])} (${n4[1]}) e ${esc(n5[0])} (${n5[1]}).</p>
        </section>
        <section class="cur">
          <h2>A vida mais longa</h2>
          <p class="cur-num dado">${longa[1]} anos</p>
          <p>${nomeLink(longa[0])} viveu de ${ano(P[longa[0]].nasc)} a ${ano(P[longa[0]].morte)}.${perto && perto[0] !== longa[0] ? ` Mais perto de ${esc(raizN)}, ${nomeLink(perto[0])} viveu ${perto[1]} anos, de ${ano(P[perto[0]].nasc)} a ${ano(P[perto[0]].morte)}.` : ""}</p>
        </section>
        ${casais.length ? `<section class="cur cur-larga">
          <h2>Quem casou com parente</h2>
          <p>Em ${casais.length} casais da árvore, marido e mulher descendiam dos mesmos antepassados. É por isso que há gente que aparece mais de uma vez.</p>
          <ul class="cur-casais">${casais.map(fraseCasal).join("")}</ul>
          ${casais.every((c) => c.hip) ? `<p class="mudo">Em todos, o caminho até o antepassado comum passa por algum elo que ainda é hipótese.</p>` : ""}
        </section>` : ""}
        <section class="cur cur-larga">
          <h2>Quanto da árvore já se conhece</h2>
          <p>Cada geração para trás dobra o número de lugares. ${completa ? `As ${completa} primeiras estão completas.` : ""} Na ${ORD[gIncompleta] || gIncompleta + ".ª"}, a árvore conhece ${conhecidos} das ${2 ** gIncompleta} pessoas.</p>
          ${barras(gers, 1, "Antepassados conhecidos em cada geração")}
        </section>
        <section class="cur cur-meia">
          <h2>De onde vieram</h2>
          <p>Onde nasceram os antepassados de quem se sabe o lugar.</p>
          ${barras(paises.map(([p, v]) => [p, v]), paises[0][1], "Antepassados por país de nascimento")}
        </section>
        <section class="cur cur-meia">
          <h2>Em que século nasceram</h2>
          <p>O século com mais gente é o ${ROM(+secTop)}${secAnt * 2 > c.seculos[secTop] ? `: ${secAnt} dos ${c.seculos[secTop]} nascidos nele são das famílias antigas de São Paulo e de Minas` : ""}.</p>
          ${barras(sec.map(([s, v]) => [`Século ${ROM(+s)}`, v]), maxSec, "Antepassados por século de nascimento")}
        </section>
        ${chegadas.length ? `<section class="cur cur-larga">
          <h2>Chegada ao Brasil</h2>
          <p>Imigrantes da Itália e de Portugal, do primeiro ao último. Os outros ramos já estavam no Brasil no período colonial.</p>
          <ol class="cur-tempo">${chegadas.map((x) => `<li><span class="ano dado">${x.quando.startsWith("entre") && x.anos.length > 1 ? x.anos[0] + "–" + (String(x.anos[1]).slice(0, 2) === String(x.anos[0]).slice(0, 2) ? String(x.anos[1]).slice(2) : x.anos[1]) : x.quando.startsWith("até") ? "até " + x.anos[0] : x.anos[0] || ""}</span>
            <a href="#/historia/chegada/${x.ancora}">${esc(x.familias)}</a></li>`).join("")}</ol>
        </section>` : ""}
        ${lembrados.length ? `<section class="cur cur-larga">
          <h2>Por que são lembrados</h2>
          <ul class="cur-lista">${lembrados.map((id) => `<li>${nomeLink(id)}<span class="mudo">${esc(P[id].lem)}</span></li>`).join("")}</ul>
        </section>` : ""}
        <section class="cur cur-larga">
          <h2>O quanto cada ligação está provada</h2>
          ${barraProva()}
        </section>
        ${D.resolve_html ? `<section class="cur cur-larga">
          <h2>O que a família pode ajudar a descobrir</h2>
          ${D.resolve_html}
          <p><a class="btn" href="#/falta">Ver tudo o que falta</a></p>
        </section>` : ""}
      </div>
      <nav class="cur-mais" aria-label="Mais páginas"><a href="#/historia">A história da família</a><a href="#/ramos">Ramos</a><a href="#/lugares">Lugares no mapa</a><a href="#/fontes">Fontes</a></nav>
    </div></div>`;
  }

  /* fatos curtos no painel da pessoa (só na E) */
  A.fatosPessoa = !E ? null : (id) => {
    const p = P[id], c = dadosCur(), f = [];
    if (!p || id === D.raiz) return "";
    if (exato(p.nasc) && exato(p.morte)) f.push(`Viveu ${ano(p.morte) - ano(p.nasc)} anos.`);
    if (p.a && p.a.length > 1) f.push(`Aparece ${p.a.length} vezes na árvore, por ${p.a.length} caminhos diferentes até ${esc(A.nomeCurto(D.raiz))}.`);
    const an = ano(p.nasc), ar = ano(P[D.raiz].nasc);
    if (an && ar && p.a) f.push(`Nasceu ${ar - an} anos antes de ${esc(A.nomeCurto(D.raiz))}.`);
    const k = semAc(A.primeiroNome(p.n)), n = c.nomesMap[k] || 0;
    const pn = A.primeiroNome(p.n), plural = /ão$/.test(pn) ? pn.replace(/ão$/, "ões") : /[aeiouéêô]$/i.test(pn) ? pn + "s" : "";
    if (p.a && n >= 8 && plural) f.push(`É ${/a$/.test(k) ? "uma das" : "um dos"} ${n} ${esc(plural)} da árvore.`);
    if (p.lem) f.push(esc(p.lem) + ".");
    return f.length ? `<ul class="fatos">${f.slice(0, 3).map((x) => `<li>${x}</li>`).join("")}</ul>` : "";
  };

  /* ---------- pessoa ---------- */
  const anosLongo = (p) => {
    const a = p.nasc ? p.nasc + (p.est && !/estimativa/.test(p.nasc) ? " (estimativa)" : "") : "";
    if (a && p.morte) return `${a} – ${p.morte}`;
    if (a) return a;
    if (p.morte) return `morte ${p.morte}`;
    return "";
  };
  function pessoa(id) {
    const p = P[id];
    // id antigo de quem teve a ficha renomeada
    if (!p && D.apelidos && D.apelidos[id]) { location.replace("#/pessoa/" + encodeURIComponent(D.apelidos[id])); return; }
    if (!p) {
      titulo("Pessoa não encontrada");
      main.innerHTML = `<section class="pagina"><div class="miolo"><h1>Pessoa não encontrada</h1>
        <p class="sub">Este endereço não corresponde a ninguém da árvore. O link pode ser de uma versão anterior do site.</p>
        <p><a class="btn cheio" href="#/pessoas">Ver todas as pessoas</a></p></div></section>`;
      return;
    }
    titulo(p.n);
    const raiz = A.ehRaiz(id);
    // o mapa do caminho até Davi, com a chance e as linhas (js/linha.js)
    const trilha = A.Linha.blocoPerfil(id);
    const ramo = ramoPorId[p.r];
    const fotos = A.fotosDe(id);
    const linha = (rot, x, c) => x && P[x] ? `<li>${A.pessoaLinha(x, c ? A.certChip(c, "elo " + A.CERT[c].curto.toLowerCase()) : "")}</li>` : "";
    const conj = (p.cj || []);
    const bloco = (rot, html) => html ? `<h3>${rot}</h3><ul>${html}</ul>` : "";
    const fam = [
      bloco("Pais", linha("Pai", p.pai, p.paiC) + linha("Mãe", p.mae, p.maeC)),
      bloco(conj.length === 1 ? esc(conj[0][2]) : "Casou com", conj.map((c) => c[0] ? linha("", c[0]) : `<li class="texto-solto">${esc(c[1])}</li>`).join("")),
      bloco("Filhos", (p.fi || []).map((f) => linha("", f)).join("") + (p.of && p.of.length ? `<li class="texto-solto">Outros filhos conhecidos: ${p.of.map(esc).join(", ")}</li>` : "")),
      bloco("Irmãos", (p.ir || []).map((f) => linha("", f)).join("")),
    ].join("");
    const onde = [
      p.lugar ? `<strong>Nascimento:</strong> ${p.lp ? "provavelmente " : ""}${esc(p.lugar)}` : "",
      p.lm ? `<strong>Morte:</strong> ${esc(p.lm)}` : "",
      p.ol ? `<strong>Outros lugares:</strong> ${esc(p.ol)}` : "",
    ].filter(Boolean);
    main.innerHTML = `<article class="miolo">
      <header class="ficha-cab">
        ${A.retrato(id, "grande")}
        <div>
          <h1>${esc(p.n)}</h1>
          <p class="par">${esc(A.parentesco(id))}</p>
          ${anosLongo(p) ? `<p class="vida">${esc(anosLongo(p))}</p>` : ""}
          ${onde.length ? `<p class="onde">${onde.join("<br>")}</p>` : ""}
          ${p.lem ? `<p class="onde"><strong>Por que é lembrado:</strong> ${esc(p.lem)}</p>` : ""}
          ${raiz ? "" : `<div class="carimbo-caixa"><span class="carimbo" data-c="${p.c}">${esc(A.CERT[p.c]?.nome || "")}</span>
            <small>${p.a ? `Certeza da ligação com ${esc(A.nomeCurto(D.raiz))}: ` : ""}${esc(p.a ? A.CERT[p.c]?.explica || "" : A.cap(A.CERT[p.c]?.explica || ""))}${p.cam ? `<br>${p.cam}.` : ""}</small></div>`}
          <div class="linha-acao">
            <a class="btn cheio" href="#/arvore/${p.a ? "caixas" : "familia"}/${encodeURIComponent(id)}">${A.ICO.arvore}Ver na árvore</a>
            <button class="btn" data-link>${A.ICO.link}Copiar link</button>
            ${ramo ? `<a class="btn" href="#/ramo/${ramo.id}">${ramo.lado === "hoje" ? "" : "Ramo "}${esc(ramo.nome)}</a>` : ""}
          </div>
        </div>
      </header>
      ${trilha}
      <div class="ficha-corpo">
        <div class="fc-a">
          ${p.tt ? `<p class="historia-tt">${esc(p.tt)}</p>` : ""}
          ${p.sabe ? `<section class="texto"><h2>O que se sabe</h2>${p.sabe}</section>` : ""}
        </div>
        <aside class="fc-f"><section class="familia-bloco" aria-label="Família">${fam || `<p class="texto-solto">Nenhum parente registrado na árvore.</p>`}</section></aside>
        <div class="fc-b">
          ${p.epoca ? `<section class="epoca texto"><h2>Como era a época</h2>${p.epoca}</section>` : ""}
          <section><h2>Fotos</h2>${fotos.length ? galeria(fotos) : `<div class="vaga-foto">${A.retrato(id)}<p>Ainda não há foto de ${esc(p.n)}. Fotos podem ser enviadas ao Davi, de preferência com o ano e o lugar.</p></div>`}</section>
          ${p.f.length ? `<section><h2>Fontes</h2><ol class="fontes-lista">${p.f.map((i) => `<li>${D.fontes[i]}</li>`).join("")}</ol></section>` : ""}
          <p class="so-impressao">Página da árvore da família Gaborim Fernandes Pereira: ${esc(A.linkPessoa(id))}. Dados atualizados em ${esc(D.gerado.split("-").reverse().join("/"))}.</p>
        </div>
      </div>
    </article>`;
    main.querySelector("[data-link]").addEventListener("click", () => A.compartilhar(id));
    if (fotos.length) ligaVisor(main, fotos);
    A.Linha.ligaPerfil(main, id);
  }

  /* ---------- lista de pessoas ---------- */
  const NOME_GER = ["", "Pais", "Avós", "Bisavós", "Trisavós", "Tetravós", "Pentavós", "Hexavós", "Heptavós", "Octavós", "Nonavós", "Decavós"];
  const filtro = { q: "", ramo: "", c: "", ordem: "nome" };
  function pessoas() {
    titulo("Pessoas");
    const total = Object.keys(P).length;
    main.innerHTML = `<section class="pagina"><div class="miolo">
      <h1>Pessoas</h1>
      <p class="sub">${total} pessoas: ${esc(A.nomeCurto(D.raiz))}, ${S.antepassados} antepassados e ${S.parentes} parentes de hoje.</p>
      <div class="filtros">
        <div class="busca"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <label class="sr" for="filtro-nome">Filtrar pelo nome</label><input id="filtro-nome" type="search" placeholder="Filtrar pelo nome" value="${esc(filtro.q)}" autocomplete="off"></div>
        <label class="sr" for="filtro-ramo">Ramo</label>
        <select id="filtro-ramo"><option value="">Todos os ramos</option>${D.ramos.map((r) => `<option value="${r.id}"${filtro.ramo === r.id ? " selected" : ""}>${esc(r.nome)}</option>`).join("")}</select>
        <label class="sr" for="filtro-ordem">Ordem</label>
        <select id="filtro-ordem"><option value="nome">Por nome</option><option value="ger"${filtro.ordem === "ger" ? " selected" : ""}>Por geração</option><option value="ano"${filtro.ordem === "ano" ? " selected" : ""}>Por ano de nascimento</option><option value="chance"${filtro.ordem === "chance" ? " selected" : ""}>Por chance de ser antepassado</option></select>
        <div class="chips" role="group" aria-label="Grau de certeza">
          ${[["", "Todos"], ["confirmado", "Confirmado"], ["provavel", "Provável"], ["hipotese", "Hipótese"], ["familia", "Pela família"]].map(([v, t]) => `<button data-c="${v}" aria-pressed="${filtro.c === v}">${t}</button>`).join("")}</div>
      </div>
      <p class="contagem" id="contagem" aria-live="polite"></p>
      <ul class="lista-pessoas" id="lista"></ul>
    </div></section>`;
    const lista = document.getElementById("lista");
    let pintura = 0;
    const pinta = () => {
      const q = A.semAcento(filtro.q).trim();
      let ids = Object.keys(P).filter((id) => {
        const p = P[id];
        if (filtro.ramo && p.r !== filtro.ramo) return false;
        if (filtro.c && p.c !== filtro.c) return false;
        if (q) {
          const n = A.semAcento(p.n), ft = n.split(/[\s,()]+/).map(A.fon);
          if (!q.split(/\s+/).every((t) => n.includes(t) || (A.fon(t).length >= 3 && ft.some((k) => k.startsWith(A.fon(t)))))) return false;
        }
        return true;
      });
      const nomeOrd = (a, b) => P[a].n.localeCompare(P[b].n, "pt");
      let grupo;
      if (filtro.ordem === "nome") { ids.sort(nomeOrd); grupo = (id) => A.semAcento(P[id].n[0]).toUpperCase(); }
      else if (filtro.ordem === "ger") {
        const g = (id) => (P[id].g == null ? -1 : P[id].g);
        ids.sort((a, b) => g(a) - g(b) || nomeOrd(a, b));
        grupo = (id) => { const x = g(id); return x < 0 ? "Parentes de hoje" : x === 0 ? A.nomeCurto(D.raiz) : NOME_GER[x] || `${x} gerações acima`; };
      } else if (filtro.ordem === "chance") {
        const ch = (id) => (id === D.raiz ? 2 : A.chance(id) ?? -1);
        ids.sort((a, b) => ch(b) - ch(a) || nomeOrd(a, b));
        const faixa = (v) => (v >= 0.5 ? "Chance de 50% ou mais" : v >= 0.2 ? "Chance de 20 a 50%" : v >= 0.1 ? "Chance de 10 a 20%" : v >= 0.05 ? "Chance de 5 a 10%" : v >= 0.01 ? "Chance de 1 a 5%" : "Chance menor que 1%");
        grupo = (id) => (id === D.raiz ? A.nomeCurto(D.raiz) : A.chance(id) == null ? "Parentes de hoje" : faixa(A.chance(id)));
      } else {
        const y = (id) => ano(P[id].nasc) || 99999;
        ids.sort((a, b) => y(a) - y(b) || nomeOrd(a, b));
        grupo = (id) => { const v = ano(P[id].nasc); return v ? `Anos ${Math.floor(v / 100) * 100}` : "Sem data"; };
      }
      let atual = null;
      const html = [];
      ids.forEach((id) => {
        const gr = grupo(id);
        if (gr !== atual) { atual = gr; html.push(`<li class="grupo-letra" aria-hidden="true">${esc(gr)}</li>`); }
        const ch = filtro.ordem === "chance" && id !== D.raiz && A.chance(id) != null ? `<span class="dado">${A.pct(A.chance(id))}</span> · ` : "";
        html.push(`<li>${A.pessoaLinha(id, ch + A.certChip(P[id].c))}</li>`);
      });
      // as primeiras linhas aparecem já; o resto entra nos quadros seguintes
      const vez = ++pintura;
      lista.innerHTML = html.slice(0, 140).join("");
      const resto = (i) => { if (vez !== pintura || i >= html.length || !document.body.contains(lista)) return; lista.insertAdjacentHTML("beforeend", html.slice(i, i + 160).join("")); requestAnimationFrame(() => resto(i + 160)); };
      requestAnimationFrame(() => resto(140));
      document.getElementById("contagem").textContent = ids.length === total ? `${total} pessoas` : `${ids.length} de ${total} pessoas`;
    };
    let espera = 0;
    document.getElementById("filtro-nome").addEventListener("input", (e) => { filtro.q = e.target.value; clearTimeout(espera); espera = setTimeout(pinta, 110); });
    document.getElementById("filtro-ramo").addEventListener("change", (e) => { filtro.ramo = e.target.value; pinta(); });
    document.getElementById("filtro-ordem").addEventListener("change", (e) => { filtro.ordem = e.target.value; pinta(); });
    main.querySelector(".chips").addEventListener("click", (e) => {
      const b = e.target.closest("[data-c]");
      if (!b) return;
      filtro.c = b.dataset.c;
      main.querySelectorAll(".chips button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      pinta();
    });
    pinta();
  }

  /* ---------- ramos ---------- */
  function ramos() {
    titulo("Ramos");
    main.innerHTML = `<section class="pagina"><div class="miolo"><h1>Ramos</h1>
      <p class="sub">Cada ramo reúne os antepassados de um sobrenome e usa a mesma cor do leque.</p>
      ${gruposRamos(true)}</div></section>`;
  }
  function ramo(rid) {
    const r = ramoPorId[rid];
    if (!r) return naoAchou();
    titulo(r.nome);
    const porGer = {};
    r.pessoas.forEach((id) => { const g = P[id].g == null ? -1 : P[id].g; (porGer[g] = porGer[g] || []).push(id); });
    const gs = Object.keys(porGer).map(Number).sort((a, b) => a - b);
    main.innerHTML = `<section class="pagina"><div class="miolo">
      <p style="margin:0 0 6px"><a class="voltar" href="#/ramos">Todos os ramos</a></p>
      <h1>${esc(r.nome)}</h1>
      <p class="sub">${esc(r.texto || "")} ${r.lado === "pai" ? "Ramo do lado do pai." : r.lado === "mae" ? "Ramo do lado da mãe." : ""}</p>
      <div class="com-lado"><div>
        ${r.historia_html ? `<div class="texto leitura">${r.historia_html}</div>` : ""}
        ${gs.map((g) => `<h2 style="margin-top:1.4em;font-size:1.4rem">${g < 0 ? "Parentes de hoje" : g === 0 ? esc(A.nomeCurto(D.raiz)) : NOME_GER[g] || `${g} gerações acima`}</h2>
          <ul class="lista-pessoas">${porGer[g].sort((a, b) => P[a].n.localeCompare(P[b].n, "pt")).map((id) => `<li>${A.pessoaLinha(id, A.certChip(P[id].c))}</li>`).join("")}</ul>`).join("")}
      </div>
      <aside><div class="familia-bloco"><h3>Neste ramo</h3><p class="texto-solto">${r.pessoas.length} pessoas</p>
        <h3>Certeza das ligações</h3><ul>${["confirmado", "provavel", "hipotese", "familia"].map((c) => { const k = r.pessoas.filter((id) => P[id].c === c).length; return k ? `<li class="texto-solto">${A.certChip(c, `${k} ${A.CERT[c].curto.toLowerCase()}`)}</li>` : ""; }).join("")}</ul></div></aside>
      </div></div></section>`;
  }

  /* ---------- textos longos ---------- */
  // Os textos longos ficam em dados/textos.js, baixado só quando uma página de
  // texto abre: a capa, a árvore e o perfil carregam só o núcleo. É um
  // <script> e não fetch para abrir também direto do disco (file://).
  let pedidoTextos = null;
  function comTextos(desenha) {
    if (D.textosProntos) return desenha();
    const hash = location.hash;
    main.innerHTML = `<section class="pagina"><div class="miolo"><p class="sub" role="status">Carregando o texto.</p></div></section>`;
    if (!pedidoTextos) {
      pedidoTextos = new Promise((ok, falhou) => {
        const base = document.querySelector('script[src*="dados/arvore.js"]');
        const s = document.createElement("script");
        s.src = (base ? base.src : "dados/arvore.js").replace(/arvore\.js(\?[^#]*)?$/, `textos.js?v=${D.textos_v || ""}`);
        s.onload = () => { Object.assign(D.paginas, window.ARVORE_TEXTOS || {}); D.textosProntos = true; ok(); };
        s.onerror = () => { pedidoTextos = null; s.remove(); falhou(); };
        document.head.appendChild(s);
      });
    }
    pedidoTextos.then(() => { if (location.hash === hash) desenha(); }, () => {
      if (location.hash === hash) main.innerHTML = `<section class="pagina"><div class="miolo"><p class="sub" role="status">O texto não carregou, provavelmente por falta de internet. Abra a página de novo para tentar outra vez.</p></div></section>`;
    });
  }
  const ABAS = [["historia", ""], ["chegada", "chegada"], ["vidas", "vidas"], ["nomes", "nomes"]];
  function historia(sub, ancora) {
    if (!D.textosProntos) return comTextos(() => historia(sub, ancora));
    const chave = ABAS.find(([, s]) => s === (sub || ""))?.[0] || "historia";
    const pg = D.paginas[chave];
    if (!pg || !pg.html) return naoAchou();
    titulo(pg.titulo);
    main.innerHTML = `<section class="pagina"><div class="miolo">
      <h1>História</h1>
      <ul class="abas">${ABAS.map(([k, s]) => D.paginas[k]?.titulo ? `<li><a href="#/historia${s ? "/" + s : ""}"${k === chave ? ' aria-current="page"' : ""}>${esc(D.paginas[k].titulo)}</a></li>` : "").join("")}</ul>
      <div class="texto leitura">${chave === "historia" ? "" : `<h2 style="margin-top:0">${esc(pg.titulo)}</h2>`}${pg.html}</div>
    </div></section>`;
    if (ancora) setTimeout(() => document.getElementById(ancora)?.scrollIntoView(), 30);
  }
  function fontes() {
    if (!D.textosProntos) return comTextos(fontes);
    const pg = D.paginas.fontes;
    titulo("Fontes");
    main.innerHTML = `<section class="pagina"><div class="miolo">
      <h1>Fontes</h1>
      <p class="sub">${D.fontes.length} registros, documentos e estudos usados na árvore. Cada pessoa tem as suas fontes na própria página.</p>
      <div class="filtros"><div class="busca"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <label class="sr" for="filtro-fonte">Filtrar as fontes</label><input id="filtro-fonte" type="search" placeholder="Filtrar por nome, lugar ou ano" autocomplete="off"></div></div>
      <p class="contagem" id="contagem" aria-live="polite"></p>
      <div class="texto leitura" id="fontes-txt">${pg?.html || ""}</div></div></section>`;
    const lis = [...main.querySelectorAll("#fontes-txt li")];
    const cont = document.getElementById("contagem");
    document.getElementById("filtro-fonte").addEventListener("input", (e) => {
      const q = A.semAcento(e.target.value).trim();
      let k = 0;
      lis.forEach((li) => { const ok = !q || A.semAcento(li.textContent).includes(q); li.hidden = !ok; if (ok) k++; });
      cont.textContent = q ? `${k} de ${lis.length}` : "";
    });
  }
  function falta() {
    if (!D.textosProntos) return comTextos(falta);
    const pg = D.paginas.falta;
    titulo("O que falta descobrir");
    main.innerHTML = `<section class="pagina"><div class="miolo">
      <h1>O que falta descobrir</h1>
      <div class="texto leitura">${pg?.html || ""}</div></div></section>`;
  }

  /* ---------- lugares ---------- */
  function lugares() {
    titulo("Lugares");
    const porPais = {};
    D.lugares.forEach((l) => (porPais[l.pais] = porPais[l.pais] || []).push(l));
    const ordem = Object.keys(porPais).sort((a, b) => porPais[b].reduce((s, l) => s + l.pessoas.length, 0) - porPais[a].reduce((s, l) => s + l.pessoas.length, 0));
    const comGeo = D.lugares.filter((l) => l.geo);
    main.innerHTML = `<section class="pagina"><div class="miolo">
      <h1>Lugares</h1>
      <p class="sub">Lugares de nascimento dos antepassados e dos parentes de hoje: ${D.lugares.length} lugares em ${ordem.length} países.</p>
      <div id="mapa" role="region" aria-label="Mapa dos lugares de nascimento"><div class="mapa-aviso">Carregando o mapa.</div></div>
      <div class="paises">${ordem.map((pais) => {
        const ls = porPais[pais].sort((a, b) => b.pessoas.length - a.pessoas.length || a.nome.localeCompare(b.nome, "pt"));
        const tot = ls.reduce((s, l) => s + l.pessoas.length, 0);
        return `<section><h2>${esc(pais)} <small>${tot} ${tot === 1 ? "pessoa" : "pessoas"}</small></h2>${ls.map((l) => `<details>
          <summary><span>${esc(l.nome)}</span><span>${l.pessoas.length}</span></summary>
          <ul>${l.pessoas.sort((a, b) => (ano(P[a].nasc) || 0) - (ano(P[b].nasc) || 0)).map((id) => `<li><a href="#/pessoa/${encodeURIComponent(id)}">${esc(P[id].n)}</a> <span class="dado mudo">${esc(A.anos(P[id]))}</span></li>`).join("")}</ul></details>`).join("")}</section>`;
      }).join("")}</div>
      <p class="mudo" style="margin-top:20px;font-size:.92rem">Os lugares registrados como prováveis aparecem no mapa da mesma forma que os confirmados. Quando se conhece apenas o país, a pessoa consta da lista, mas não do mapa.</p>
    </div></section>`;
    carregaMapa(comGeo);
  }
  let leaflet = null;
  function carregaMapa(comGeo) {
    const caixa = document.getElementById("mapa");
    const usa = (L) => {
      if (!document.body.contains(caixa)) return;
      caixa.innerHTML = "";
      const escuro = document.documentElement.dataset.tema === "escuro";
      // os botões de zoom do Leaflet vêm com "Zoom in" e "Zoom out" (nome e dica) em inglês
      const mapa = L.map(caixa, { scrollWheelZoom: false, worldCopyJump: true, zoomControl: false });
      L.control.zoom({ zoomInTitle: "Aproximar", zoomOutTitle: "Afastar" }).addTo(mapa);
      // e o × do balão de cada lugar vem como "Close popup"
      mapa.on("popupopen", (e) => { const x = e.popup.getElement()?.querySelector(".leaflet-popup-close-button"); if (x) { x.setAttribute("aria-label", "Fechar"); x.title = "Fechar"; } });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18, className: escuro ? "mapa-escuro" : "mapa-claro",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(mapa);
      const cor = getComputedStyle(document.documentElement).getPropertyValue("--lacre").trim();
      const pts = [];
      comGeo.forEach((l) => {
        const [la, lo] = l.geo;
        pts.push([la, lo]);
        const lista = l.pessoas.slice(0, 12).map((id) => `<a href="#/pessoa/${encodeURIComponent(id)}">${esc(P[id].n)}</a>`).join("<br>");
        L.circleMarker([la, lo], { radius: 5 + Math.min(12, Math.sqrt(l.pessoas.length) * 2.4), color: cor, weight: 2, fillColor: cor, fillOpacity: 0.35 })
          .addTo(mapa).bindPopup(`<strong>${esc(l.nome)}</strong>${l.geo[2] ? " <em>(aproximado)</em>" : ""}<br>${lista}${l.pessoas.length > 12 ? `<br>e mais ${l.pessoas.length - 12}` : ""}`);
      });
      if (pts.length) mapa.fitBounds(pts, { padding: [20, 20] });
      else mapa.setView([20, -20], 2);
    };
    if (leaflet) return usa(leaflet);
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    css.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="; css.crossOrigin = "";
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    js.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="; js.crossOrigin = "";
    js.onload = () => { leaflet = window.L; usa(leaflet); };
    js.onerror = () => { caixa.innerHTML = `<div class="mapa-aviso">O mapa não carregou, provavelmente por falta de internet. A lista abaixo tem os mesmos lugares.</div>`; };
    document.head.appendChild(js);
  }

  /* ---------- fotos ---------- */
  function fotos() {
    titulo("Fotos");
    const fs = D.fotos.slice().reverse();
    main.innerHTML = `<section class="pagina"><div class="miolo">
      <h1>Fotos</h1>
      ${fs.length ? `<p class="sub">${fs.length} ${fs.length === 1 ? "foto" : "fotos"}.</p>${galeria(fs)}`
        : `<div class="vaga-foto" style="max-width:680px"><span class="retrato grande" aria-hidden="true"><span class="ini">?</span></span>
          <p>Ainda não há fotos. Retratos, documentos e fotos de família podem ser enviados ao Davi, de preferência com o nome de quem aparece, o ano e o lugar.</p></div>`}
    </div></section>`;
    if (fs.length) ligaVisor(main, fs);
  }

  function naoAchou() {
    titulo("Página não encontrada");
    main.innerHTML = `<section class="pagina"><div class="miolo"><h1>Página não encontrada</h1>
      <p class="sub">Este endereço não existe no site.</p><p><a class="btn cheio" href="#/">Ir para o início</a></p></div></section>`;
  }

  /* ---------- roteador ---------- */
  let redesenho = null;
  function rota() {
    let h = location.hash.replace(/^#\/?/, "");
    const velho = h.match(/^p-(\d+)$/); // links do site antigo
    if (velho && D.ahnen[velho[1]]) { location.replace("#/pessoa/" + encodeURIComponent(D.ahnen[velho[1]])); return; }
    const partes = h.split("/").map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    const r = partes[0] || "";
    redesenho = null; arvoreViva = null;
    document.body.style.overflow = "";
    A.marcaMenu(r);
    if (r === "") { if (E) arvore([]); else inicio(); }
    else if (r === "curiosidades") curiosidades();
    else if (r === "arvore") arvore(partes.slice(1));
    else if (r === "pessoa") pessoa(partes[1]);
    else if (r === "pessoas") pessoas();
    else if (r === "ramos") ramos();
    else if (r === "ramo") ramo(partes[1]);
    else if (r === "historia") historia(partes[1], partes[2]);
    else if (r === "lugares") lugares();
    else if (r === "fotos") fotos();
    else if (r === "fontes") fontes();
    else if (r === "falta") falta();
    else naoAchou();
    document.querySelector(".rodape").hidden = r === "arvore" || (E && r === "");
    if (!(r === "historia" && partes[2])) window.scrollTo(0, 0);
    if (!primeira) { const h1 = main.querySelector("h1"); if (h1 && r !== "arvore" && !(E && r === "")) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); } }
    primeira = false;
  }
  window.addEventListener("hashchange", rota);
  window.addEventListener("temamudou", () => { if (redesenho) redesenho(); if (/^#\/lugares/.test(location.hash)) rota(); });
  let ultimaL = largura();
  window.addEventListener("resize", () => {
    const l = largura();
    if (Math.abs(l - ultimaL) > 80 && redesenho && !arvoreViva) { ultimaL = l; redesenho(); }
  });
  rota();
})();
