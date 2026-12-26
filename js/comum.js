/* Peças usadas por todas as páginas: dados, nomes, datas, retratos, busca, menu e tema. */
(function () {
  "use strict";
  const D = window.ARVORE;
  // tabelas por id sem herança de Object: "#/pessoa/constructor" acharia uma
  // função no lugar de uma pessoa e a página quebraria
  const semHeranca = (o) => Object.assign(Object.create(null), o || {});
  D.pessoas = semHeranca(D.pessoas); D.ahnen = semHeranca(D.ahnen); D.apelidos = semHeranca(D.apelidos);
  const P = D.pessoas;
  const A = (window.A = { D, P, semHeranca });
  // as prévias moram em previa/<x>/ e apontam para a raiz do site
  A.BASE = window.BASE || "";

  /* ---------- texto ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");
  A.esc = esc; A.semAcento = semAcento; A.cap = cap;

  const LIGA = new Set(["de", "da", "do", "dos", "das", "e", "o", "a"]);
  A.iniciais = (nome) => {
    const ps = String(nome).replace(/,.*$/, "").split(/\s+/).filter((w) => w && !LIGA.has(w.toLowerCase()));
    if (!ps.length) return "?";
    return (ps[0][0] + (ps.length > 1 ? ps[ps.length - 1][0] : "")).toUpperCase();
  };

  /* datas: "cerca de 1595" vira "c. 1595" nas caixas */
  const curta = (s) => String(s || "")
    .replace(/^cerca de /, "c. ").replace(/^depois de /, "dep. ").replace(/^antes de (julho de )?/, "ant. ")
    .replace(/, estimativa$/, "").replace(/^entre (\d+) e (\d+)$/, "$1/$2");
  A.anos = (p) => {
    const a = curta(p.nasc), b = curta(p.morte);
    if (a && b) return `${a} – ${b}`;
    if (a) return a;
    if (b) return `– ${b}`;
    return "";
  };
  A.cidade = (p) => (p.lugar ? p.lugar.split(",")[0].replace(/\s+ou\s+.*/, "") : "");
  A.lugarTxt = (p) => (p.lugar ? (p.lp ? "provavelmente " : "") + p.lugar : "");

  /* ---------- parentesco ---------- */
  A.raiz = D.raiz;
  A.ehRaiz = (id) => id === D.raiz;
  A.parentesco = (id) => {
    const p = P[id];
    if (!p) return "";
    if (id === D.raiz) return "Ponto de partida da árvore";
    const par = p.par || "";
    if (/^ancestral/.test(par)) return cap(par) + " de " + nomeCurto(D.raiz);
    if (p.g != null && p.g > 0) {
      const ger = p.g >= 2 ? `, ${p.g} gerações acima` : "";
      return `${cap(par)} de ${nomeCurto(D.raiz)}${ger}`;
    }
    return cap(par);
  };
  /* nomes com aposto ("Fernão Dias Paes, o Velho", "André, filho de Marcos"):
     no meio da frase o aposto fecha com vírgula; o primeiro nome vem sem ele */
  A.aposto = (n) => (/,\s/.test(n) ? n + "," : n);
  A.semAposto = (n) => String(n).replace(/,.*$/, "");
  A.primeiroNome = (n) => A.semAposto(n).split(" ")[0];
  const nomeCurto = (id) => (P[id] ? A.primeiroNome(P[id].n) : "");
  A.nomeCurto = nomeCurto;

  /* qual dos quatro avós leva a esta pessoa */
  A.linha = (id) => {
    const p = P[id];
    if (!p) return "";
    const a = p.a && p.a[0];
    if (a && a >= 4) {
      const g = Math.floor(Math.log2(a));
      return ["pai-pai", "pai-mae", "mae-pai", "mae-mae"][(a >> (g - 2)) - 4];
    }
    if (a === 2) return "pai-pai";
    if (a === 3) return "mae-mae";
    return "";
  };

  /* ---------- certeza ---------- */
  A.CERT = {
    confirmado: { nome: "Confirmado por registro", curto: "Confirmado", explica: "os pais constam de um registro ou documento consultado." },
    provavel: { nome: "Provável", curto: "Provável", explica: "há indícios fortes ou estudo publicado, mas nenhum registro confirma a filiação." },
    hipotese: { nome: "Hipótese", curto: "Hipótese", explica: "a ligação consta apenas de árvores colaborativas da internet ou é contestada entre estudiosos." },
    familia: { nome: "Contado pela família", curto: "Pela família", explica: "a ligação se baseia no relato da família ou em documento do acervo familiar." },
  };
  A.certChip = (c, texto) => `<span class="cert" data-c="${c}">${esc(texto || A.CERT[c]?.curto || "")}</span>`;

  /* ---------- fotos ---------- */
  const fotosDe = Object.create(null);
  (D.fotos || []).forEach((f) => (f.pessoas || []).forEach((id) => (fotosDe[id] = fotosDe[id] || []).push(f)));
  A.fotosDe = (id) => fotosDe[id] || [];
  A.retratoDe = (id) => {
    const fs = fotosDe[id];
    if (!fs) return null;
    return fs.find((f) => f.retrato === id) || fs[0];
  };
  /* <picture> com avif, webp e jpg; o navegador escolhe */
  A.picture = (f, tipo, alt, extra = "") => {
    const base = esc(`${A.BASE}fotos/${f.arquivo}-${tipo}`);
    const [w, h] = tipo === "retrato" ? [320, 400] : tipo === "media" ? f.media || [800, 1000] : f.grande || [1600, 2000];
    return `<picture><source type="image/avif" srcset="${base}.avif"><source type="image/webp" srcset="${base}.webp">` +
      `<img src="${base}.jpg" width="${w}" height="${h}" alt="${esc(alt)}" loading="lazy" decoding="async" ${extra}></picture>`;
  };
  A.retrato = (id, cls = "") => {
    const p = P[id];
    const f = A.retratoDe(id);
    const lin = A.linha(id);
    if (f) return `<span class="retrato ${cls}" data-l="${lin}">${A.picture(f, "retrato", "")}</span>`;
    return `<span class="retrato ${cls}" data-l="${lin}" aria-hidden="true"><span class="ini">${esc(A.iniciais(p ? p.n : "?"))}</span></span>`;
  };

  /* linha de pessoa usada em listas e no bloco de família */
  A.pessoaLinha = (id, extra = "", tag = "a") => {
    const p = P[id];
    if (!p) return "";
    const sub = [A.anos(p), A.cidade(p)].filter(Boolean).join(" · ");
    const href = tag === "a" ? ` href="#/pessoa/${encodeURIComponent(id)}"` : "";
    return `<${tag} class="pessoa-linha"${href}>${A.retrato(id, "p")}<span><span class="nm">${esc(p.n)}</span>` +
      `<small>${esc(sub)}${extra ? (sub ? " · " : "") + extra : ""}</small></span></${tag}>`;
  };

  /* ---------- busca ---------- */
  /* grafias da mesma família: Seleguim, Seleghin e Celeghin; Gaborim e
     Gaborin; Brambila e Brambilla; Thereza e Teresa; Ignacio e Inácio */
  const fon = (t) => t.replace(/ph/g, "f").replace(/th/g, "t").replace(/gh/g, "g").replace(/gu(?=[ei])/g, "g").replace(/gn/g, "n")
    .replace(/qu/g, "k").replace(/c(?=[ei])/g, "s").replace(/c(?!h)/g, "k").replace(/y/g, "i").replace(/w/g, "v").replace(/z/g, "s")
    .replace(/([^cln])h/g, "$1").replace(/^h/, "").replace(/(.)\1+/g, "$1").replace(/m$/, "n");
  A.fon = fon;
  const indice = Object.entries(P).map(([id, p]) => {
    const n = semAcento(p.n);
    const toks = n.split(/[\s,()]+/).filter(Boolean);
    return { id, n, toks, ftoks: toks.map(fon), ano: (p.nasc || "").match(/\d{4}/)?.[0] || "", g: p.g ?? 0.5 };
  });
  A.buscar = (q, max = 12) => {
    const qs = semAcento(q).trim().split(/\s+/).filter(Boolean);
    if (!qs.length) return [];
    const res = [];
    for (const it of indice) {
      let pontos = 0, ok = true;
      for (const t of qs) {
        if (/^\d{3,4}$/.test(t)) { if (it.ano.startsWith(t)) pontos += 2; else { ok = false; break; } continue; }
        const i = it.toks.findIndex((k) => k.startsWith(t));
        if (i === 0) pontos += 4; else if (i > 0) pontos += 2; else if (it.n.includes(t)) pontos += 1;
        else if (fon(t).length >= 3 && it.ftoks.some((k) => k.startsWith(fon(t)))) pontos += 0.8; // outra grafia; 3 letras depois de simplificar, senão "zzzz" vira "s" e acha todo S
        else { ok = false; break; }
      }
      if (ok) res.push([pontos - it.g * 0.05, it.id]);
    }
    res.sort((a, b) => b[0] - a[0] || P[a[1]].n.localeCompare(P[b[1]].n, "pt"));
    return res.slice(0, max).map((r) => r[1]);
  };

  /* liga um campo de busca a uma lista de resultados; ao escolher chama aoEscolher(id) */
  A.ligaBusca = (input, aoEscolher, opts = {}) => {
    const caixa = input.closest(".busca");
    let ul = caixa.querySelector(".resultados");
    if (!ul) {
      ul = document.createElement("ul");
      ul.className = "resultados";
      ul.id = input.id + "-res";
      ul.setAttribute("role", "listbox");
      ul.hidden = true;
      caixa.appendChild(ul);
    }
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-controls", ul.id);
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-autocomplete", "list");
    let ativo = -1, ids = [];
    const pinta = () => {
      ids = A.buscar(input.value, opts.max || 10);
      ativo = ids.length ? 0 : -1;
      if (!input.value.trim()) { ul.hidden = !opts.sempre; ul.innerHTML = ""; input.setAttribute("aria-expanded", "false"); return; }
      ul.innerHTML = ids.length
        ? ids.map((id, i) => `<li role="presentation">${A.pessoaLinha(id).replace('class="pessoa-linha"', `class="pessoa-linha" role="option" id="${ul.id}-${i}" aria-selected="${i === ativo}" data-id="${esc(id)}"`)}</li>`).join("")
        : `<li><span class="mudo">Nenhum nome encontrado. A busca também funciona apenas com o sobrenome.</span></li>`;
      ul.hidden = false;
      input.setAttribute("aria-expanded", "true");
      marca();
    };
    const marca = () => {
      ul.querySelectorAll("[role=option]").forEach((el, i) => el.setAttribute("aria-selected", i === ativo));
      if (ativo >= 0) { input.setAttribute("aria-activedescendant", `${ul.id}-${ativo}`); ul.querySelector(`#${CSS.escape(ul.id)}-${ativo}`)?.scrollIntoView({ block: "nearest" }); }
      else input.removeAttribute("aria-activedescendant");
    };
    const escolhe = (id) => { ul.hidden = true; input.setAttribute("aria-expanded", "false"); if (!opts.mantem) input.value = ""; aoEscolher(id); };
    input.addEventListener("input", pinta);
    input.addEventListener("focus", () => input.value && pinta());
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); if (ids.length) { ativo = (ativo + 1) % ids.length; marca(); } }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (ids.length) { ativo = (ativo - 1 + ids.length) % ids.length; marca(); } }
      else if (e.key === "Enter") { if (ativo >= 0 && ids[ativo]) { e.preventDefault(); escolhe(ids[ativo]); } }
      else if (e.key === "Escape") { ul.hidden = true; input.setAttribute("aria-expanded", "false"); }
    });
    ul.addEventListener("click", (e) => {
      const a = e.target.closest("[data-id]");
      if (a) { e.preventDefault(); escolhe(a.dataset.id); }
    });
    document.addEventListener("click", (e) => { if (!caixa.contains(e.target) && !opts.sempre) ul.hidden = true; });
  };

  /* ---------- menu, tema, rodapé ---------- */
  // uma direção pode trocar o menu inteiro (a E deixa só Árvore, Curiosidades e Pessoas)
  A.PAGINAS = window.PAGINAS || [
    ["#/arvore", "Árvore"], ["#/pessoas", "Pessoas"], ["#/ramos", "Ramos"], ["#/historia", "História"],
    ["#/lugares", "Lugares"], ["#/fotos", "Fotos"], ["#/fontes", "Fontes"], ["#/falta", "O que falta"],
  ];
  const menuHTML = A.PAGINAS.map(([h, t]) => `<a href="${h}">${t}</a>`).join("");
  document.getElementById("menu").innerHTML = menuHTML;
  document.getElementById("menu-gaveta").innerHTML = (window.PAGINAS ? "" : `<a href="#/">Início</a>`) + menuHTML;
  A.marcaMenu = (rota) => {
    document.querySelectorAll("#menu a, #menu-gaveta a").forEach((a) => {
      const h = a.getAttribute("href");
      const atual = h === "#/" ? rota === "" || (!!window.PAGINAS && rota === "arvore") : rota === h.slice(2) || (h === "#/ramos" && rota === "ramo");
      if (atual) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  };

  /* janela por cima de tudo (menu, busca, foto): o resto da página fica
     inerte enquanto ela está aberta, senão o Tab sai dela e o foco some
     atrás da camada que cobre a tela */
  A.prende = (dlg, sim) => [...document.body.children].forEach((e) => { if (e !== dlg && e.tagName !== "SCRIPT") e.inert = sim; });
  const gaveta = document.getElementById("gaveta");
  const abreMenu = document.getElementById("abre-menu");
  const fechaGaveta = () => { gaveta.hidden = true; A.prende(gaveta, false); abreMenu.setAttribute("aria-expanded", "false"); document.body.style.overflow = ""; };
  abreMenu.addEventListener("click", () => {
    gaveta.hidden = false; A.prende(gaveta, true); abreMenu.setAttribute("aria-expanded", "true"); document.body.style.overflow = "hidden";
    document.getElementById("fecha-menu").focus();
  });
  document.getElementById("fecha-menu").addEventListener("click", () => { fechaGaveta(); abreMenu.focus(); });
  gaveta.addEventListener("click", (e) => { if (e.target.closest("a")) fechaGaveta(); });

  const buscaCheia = document.getElementById("busca-cheia");
  const fechaBusca = () => { buscaCheia.hidden = true; A.prende(buscaCheia, false); document.body.style.overflow = ""; };
  document.getElementById("abre-busca").addEventListener("click", () => {
    buscaCheia.hidden = false; A.prende(buscaCheia, true); document.body.style.overflow = "hidden"; document.getElementById("busca-cel").focus();
  });
  document.getElementById("fecha-busca").addEventListener("click", () => { fechaBusca(); document.getElementById("abre-busca").focus(); });
  A.irPessoa = (id) => { location.hash = "#/pessoa/" + encodeURIComponent(id); };
  A.ligaBusca(document.getElementById("busca-topo"), (id) => A.irPessoa(id));
  A.ligaBusca(document.getElementById("busca-cel"), (id) => { fechaBusca(); A.irPessoa(id); }, { max: 20 });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!gaveta.hidden) { fechaGaveta(); abreMenu.focus(); }
      if (!buscaCheia.hidden) { fechaBusca(); document.getElementById("abre-busca").focus(); }
    }
    if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      const i = document.getElementById("busca-topo");
      if (i.offsetParent) { e.preventDefault(); i.focus(); }
    }
  });

  const tema = document.getElementById("tema");
  const pintaTema = () => {
    const escuro = document.documentElement.dataset.tema === "escuro";
    tema.setAttribute("aria-label", escuro ? "Usar o tema claro" : "Usar o tema escuro");
    tema.innerHTML = escuro
      ? `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
      : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
  };
  tema.addEventListener("click", () => {
    const novo = document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro";
    document.documentElement.dataset.tema = novo;
    try { localStorage.setItem("tema", novo); } catch (e) {}
    pintaTema();
    window.dispatchEvent(new Event("temamudou"));
  });
  pintaTema();

  const s = D.stats;
  const dataBR = D.gerado.split("-").reverse().join("/");
  document.getElementById("rodape").innerHTML = `<div class="miolo">
    <div><b>Família Gaborim Fernandes Pereira</b>
      <p>${s.antepassados} antepassados e ${s.parentes} parentes de hoje. Atualizado em ${dataBR}.</p>
      <p>Este site não aparece no Google nem em outros buscadores e só pode ser aberto por quem tem o link.</p></div>
    <nav aria-label="Páginas, no rodapé">${window.PAGINAS ? "" : `<a href="#/">Início</a>`}${menuHTML}${window.PAGINAS ? `<a href="#/fontes">Fontes</a>` : ""}</nav></div>`;

  /* aviso curto no pé da tela */
  A.aviso = (txt) => {
    const d = document.createElement("div");
    d.className = "aviso-copiado"; d.setAttribute("role", "status"); d.textContent = txt;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 2600);
  };

  /* link que se manda no WhatsApp: a página curta de p/, que tem a prévia */
  A.linkPessoa = (id) => new URL(`${A.BASE}p/${encodeURIComponent(id)}.html`, location.href.split("#")[0]).href;
  A.compartilhar = async (id) => {
    const url = A.linkPessoa(id);
    const p = P[id];
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: p.n, url }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); A.aviso("Link copiado"); }
    catch (e) { prompt("Copie o link:", url); }
  };

  A.ICO = {
    mais: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
    menos: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
    fechar: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    link: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    arvore: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21v-9M12 12 6 7M12 12l6-5M6 7V3M18 7V3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="21" r="1.5" fill="currentColor"/></svg>`,
    centro: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  };
})();
