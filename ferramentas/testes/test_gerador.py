"""Testes do gerador (ferramentas/gerar_dados.py), sem internet e sem o vault.

Da raiz do repositório:
    python -m unittest discover -s ferramentas/testes -v

Cada teste monta um vault pequeno numa pasta temporária. O gerador lê
ramos.json, lugares.json e apelidos.json de FERR e grava p/ em RAIZ; os
testes apontam os dois para a pasta temporária, então nada no repositório
muda.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "ferramentas"))
import cartoes  # noqa: E402
import gerar_dados as g  # noqa: E402

PESO = {"confirmado": 0.98, "provavel": 0.75, "hipotese": 0.45}

NOTAS = {
    "Historia-da-Familia": "---\ntitle: História da família\n---\n# História\n\nTexto.\n",
    "Chegada-da-Familia-ao-Brasil": "---\ntitle: Chegada\n---\n# Chegada\n",
}

# Davi <- Marcelo (confirmado) e Ana (provável); os dois são filhos de Zeca
# (hipótese por Marcelo, confirmado por Ana); Zeca <- Wal (provável).
BASICO = {
    "1-Familia-proxima/Davi.md": """
        ---
        title: Davi
        geracao: 0
        nascimento: "2007"
        ---
        ## Família
        - **Pai:** [[Marcelo]] (confirmado)
        - **Mãe:** [[Ana]] (provável)
        """,
    "2-Lado-do-pai/Gaborim/Marcelo.md": """
        ---
        title: Marcelo
        parentesco: pai
        geracao: 1
        nascimento: "1975"
        ---
        ## Família
        - **Pai:** [[Zeca]] (hipótese)
        """,
    "3-Lado-da-mae/Moreira/Ana.md": """
        ---
        title: Ana
        parentesco: mãe
        geracao: 1
        nascimento: "1976"
        ---
        ## Família
        - **Pai:** [[Zeca]] (confirmado)
        """,
    "2-Lado-do-pai/Gaborim/Zeca.md": """
        ---
        title: Zeca
        parentesco: avô
        geracao: 2
        nascimento: "1806"
        morte: "1834"
        ---
        - **Nascimento:** 1806, Tatuí, SP
        ## Família
        - **Pai:** [[Wal]] (provável)
        """,
    "2-Lado-do-pai/Gaborim/Wal.md": """
        ---
        title: Wal
        geracao: 3
        ---
        ## Família
        """,
}


class Base(unittest.TestCase):
    """Vault e pastas de trabalho temporários; FERR e RAIZ do gerador apontam para eles."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="arvore-teste-"))
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.vault = self.tmp / "vault"
        self.ferr = self.tmp / "ferr"
        self.raiz = self.tmp / "site"
        for p in (self.ferr, self.raiz):
            p.mkdir()
        shutil.copy(REPO / "ferramentas" / "ramos.json", self.ferr / "ramos.json")
        (self.ferr / "lugares.json").write_text("{}", encoding="utf-8")
        self.apelidos({})
        antigos = (g.FERR, g.RAIZ)
        g.FERR, g.RAIZ = self.ferr, self.raiz
        self.addCleanup(lambda: setattr(g, "FERR", antigos[0]) or setattr(g, "RAIZ", antigos[1]))
        g.AVISOS.clear()

    def apelidos(self, d: dict):
        (self.ferr / "apelidos.json").write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")

    def vault_com(self, fichas: dict, notas: dict | None = None) -> Path:
        base = self.vault / "Areas" / "Family-Tree-Davi"
        for nome, txt in (NOTAS if notas is None else notas).items():
            (base / f"{nome}.md").parent.mkdir(parents=True, exist_ok=True)
            (base / f"{nome}.md").write_text(txt, encoding="utf-8")
        for rel, txt in fichas.items():
            arq = base / "Pessoas" / rel
            arq.parent.mkdir(parents=True, exist_ok=True)
            if isinstance(txt, bytes):
                arq.write_bytes(txt)
            else:
                arq.write_text(textwrap.dedent(txt).lstrip("\n"), encoding="utf-8")
        return self.vault

    def montar(self, fichas: dict, **kw) -> dict:
        return g.montar(self.vault_com(fichas, **kw), False)

    def avisos(self, trecho: str) -> list[str]:
        return [a for a in g.AVISOS if trecho in a]

    def montar_a_parte(self, fichas: dict, env: dict | None = None) -> tuple[dict, list[str]]:
        """Monta em outro processo, com prazo: um laço infinito do gerador (o
        antigo, com ciclo) falha o teste em vez de travar e encher a memória."""
        vault = self.vault_com(fichas)
        cod = ("import sys,json;sys.path.insert(0,sys.argv[1]);import gerar_dados as g;from pathlib import Path;"
               "g.FERR=Path(sys.argv[3]);g.RAIZ=Path(sys.argv[4]);d=g.montar(Path(sys.argv[2]),False);"
               "sys.stdout.write(json.dumps([d,g.AVISOS],ensure_ascii=False))")
        r = subprocess.run([sys.executable, "-c", cod, str(REPO / "ferramentas"), str(vault), str(self.ferr), str(self.raiz)],
                           capture_output=True, text=True, timeout=30, encoding="utf-8",
                           env=dict(os.environ, PYTHONIOENCODING="utf-8", **(env or {})))
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)


# --------------------------------------------------------------------------
class Privacidade(unittest.TestCase):
    PEGA = [
        "CPF 123.456.789-09", "CPF: 52998224725", "529.982.247-25", "52998224725", "RG 12.345.678-9",
        "(67) 99999-9999", "(67) 3345-6789", "+55 67 99999-9999", "+49 151 23456789", "67 99999-9999",
        "fulano@gmail.com", "CEP 79002-000", "passaporte FX123456", "título de eleitor 1234 5678 9012",
        "PIS 123.45678.90-1", "CNH 12345678901",
        "Rua das Flores, 123", "Avenida Afonso Pena 1500", "rua 14 de Julho, nº 2300", "Av. Paulista, 1000",
        "rua das flores 123", "Rua 25 de Março 1200", "rua Bahia nº 45", "Travessa do Carmo n. 7", "Alameda Santos 2000",
    ]
    DEIXA = [
        "1806–1834", "1806-1834", "(1806-1834)", "1806 – 1834", "de 1806 a 1834", "entre 1806 e 1834",
        "12/03/1806", "12.03.1806", "registros de 1806 a 1834", "12 1890-1895", "assento 1234",
        "livro 3, folha 45", "1806/1834", "os filhos 1888, 1894, 1900 e 1905", "8.800 italianos em 1908",
        "https://www.familysearch.org/ark:/61903/3:1:3Q9M-CSD3-NS85",
        # ano depois do nome de uma rua ou estrada, sem vírgula
        "Morava na rua dos Amados quando casou em 1865.", "Morava na rua das Parreiras em 1911",
        "a estrada de ferro chegou em 1890", "na praça da Sé desde 1554",
        "a avenida onde Helena e José moravam em 1950", "Morava na Rua Direita até 1890",
        "rua das Parreiras em 1911 com 3 filhos", "a estrada de 1720", "a rodovia Fernão Dias, de 1961",
    ]

    def test_pega_dado_pessoal(self):
        for t in self.PEGA:
            with self.subTest(t=t):
                self.assertTrue(g.achados(t), f"a peneira deixou passar {t!r}")

    def test_nao_quebra_data_nem_ano(self):
        for t in self.DEIXA:
            with self.subTest(t=t):
                self.assertEqual(g.achados(t), [], f"a peneira tirou {t!r}")

    def test_limpar_troca_e_avisa(self):
        g.AVISOS.clear()
        saida = g.limpar_privado("Ligar para (67) 99999-9999 depois de 1950.", "teste")
        self.assertEqual(saida, "Ligar para [retirado] depois de 1950.")
        self.assertTrue(any("telefone" in a for a in g.AVISOS))


class PeneiraNaFicha(Base):
    def test_campos_da_ficha_passam_pela_peneira(self):
        fichas = dict(BASICO)
        fichas["1-Familia-proxima/Tia.md"] = """
            ---
            title: Tia
            nascimento: "1950"
            ---
            - **Nascimento:** 1950, Rua das Flores, 123, Tatuí, SP
            ## Família
            - **Outros filhos conhecidos:** Bia (fone (15) 99999-1234), Pedro
            ## O que se sabe
            Morava na rua das Parreiras em 1911. CPF 529.982.247-25.
            """
        d = self.montar(fichas)
        txt = json.dumps(d, ensure_ascii=False)
        self.assertEqual(g.achados(txt), [])
        self.assertIn("1911", d["pessoas"]["Tia"]["sabe"])
        self.assertIn("Pedro", d["pessoas"]["Tia"]["of"])
        self.assertNotIn("Flores, 123", " ".join(l["nome"] for l in d["lugares"]))


# --------------------------------------------------------------------------
class Chance(Base):
    ESPERADO = {
        "Marcelo": 0.98,
        "Ana": 0.75,
        # duas linhas: 1 - (1 - 0,45 * 0,98) * (1 - 0,98 * 0,75)
        "Zeca": 1 - (1 - 0.45 * 0.98) * (1 - 0.98 * 0.75),
        "Wal": 0.75 * (1 - (1 - 0.45 * 0.98) * (1 - 0.98 * 0.75)),
    }

    def test_conta_feita_a_mao(self):
        self.assertAlmostEqual(self.ESPERADO["Zeca"], 0.851865, places=6)
        d = self.montar(BASICO)
        self.assertEqual(d["pessoas"]["Zeca"]["a"], [4, 6])
        a = cartoes._chance(d["pessoas"], d["raiz"])
        for pid, v in self.ESPERADO.items():
            with self.subTest(pid=pid):
                self.assertAlmostEqual(a(pid), v, places=12)

    @unittest.skipUnless(shutil.which("node"), "sem node: a conta do site (js/linha.js) não foi testada")
    def test_site_faz_a_mesma_conta(self):
        d = self.montar(BASICO)
        dados = self.tmp / "dados.json"
        dados.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
        js = ("const fs=require('fs');const D=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));"
              "globalThis.window={A:{D,P:D.pessoas,esc:String,nomeCurto:(x)=>x}};require(process.argv[2]);"
              "const A=window.A;console.log(JSON.stringify(Object.fromEntries(process.argv.slice(3).map((i)=>[i,A.chance(i)]))));")
        r = subprocess.run(["node", "-e", js, str(dados), str(REPO / "js" / "linha.js"), *self.ESPERADO],
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        no_site = json.loads(r.stdout)
        for pid, v in self.ESPERADO.items():
            with self.subTest(pid=pid):
                self.assertAlmostEqual(no_site[pid], v, places=12)


# --------------------------------------------------------------------------
class Apelidos(Base):
    def test_corrente_e_erros(self):
        self.apelidos({"_leia": "x", "Velho-1": "Velho-2", "Velho-2": "Zeca", "Volta-1": "Volta-2",
                       "Volta-2": "Volta-1", "../index": "Zeca", "Wal": "Zeca", "Sumiu": "Ninguem"})
        d = self.montar(BASICO)
        self.assertEqual(d["apelidos"], {"Velho-1": "Zeca", "Velho-2": "Zeca"})
        self.assertTrue(self.avisos("'../index' não serve de id"))
        self.assertTrue(self.avisos("Wal voltou a existir"))
        self.assertTrue(self.avisos("Sumiu aponta para Ninguem"))
        self.assertTrue(self.avisos("Volta-1 aponta para Volta-2"))

    def test_foto_de_ficha_renomeada_segue_o_apelido(self):
        self.apelidos({"Zeca-Antigo": "Zeca"})
        (self.raiz / "fotos").mkdir()
        (self.raiz / "fotos" / "fotos.json").write_text(json.dumps([
            {"arquivo": "Zeca-Antigo-1", "pessoas": ["Zeca-Antigo"], "retrato": "Zeca-Antigo", "legenda": "Zeca"},
            {"arquivo": "Ninguem-1", "pessoas": ["Ninguem"], "legenda": "?"},
        ]), encoding="utf-8")
        d = self.montar(BASICO)
        self.assertEqual([(f["arquivo"], f["pessoas"], f.get("retrato")) for f in d["fotos"]],
                         [("Zeca-Antigo-1", ["Zeca"], "Zeca")])
        self.assertTrue(self.avisos("a foto Ninguem-1 cita Ninguem"))

    def test_pagina_curta_do_id_antigo_vai_para_o_novo(self):
        self.apelidos({"Zeca-Antigo": "Zeca"})
        d = self.montar(BASICO)
        g.paginas_pessoa(d, "https://exemplo.github.io/arvore/")
        h = (self.raiz / "p" / "Zeca-Antigo.html").read_text(encoding="utf-8")
        self.assertIn('url=../#/pessoa/Zeca"', h)
        self.assertIn("<title>Zeca</title>", h)
        self.assertTrue((self.raiz / "p" / "Zeca.html").exists())


# --------------------------------------------------------------------------
class Escape(Base):
    def setUp(self):
        super().setUp()
        self.md = g.MD({"Ana", "Jo'ao"}, {"Historia-da-Familia": "#/historia"})

    def test_texto_da_ficha_nao_vira_html(self):
        for t in ["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "[[Ana|<b>Ana</b>]]",
                  "[[Nao-Existe|<i>x</i>]]", "`<b>`"]:
            with self.subTest(t=t):
                self.assertNotIn("<script", self.md.inline(t))
                self.assertNotRegex(self.md.inline(t), r"<(img|b|i)\b")

    def test_so_link_http_e_com_noopener(self):
        for t in ["[x](javascript:alert(1))", "[x](JaVaScRiPt:alert(1))", "[x](data:text/html,oi)", "[x](//mau.com)"]:
            with self.subTest(t=t):
                self.assertNotIn("<a", self.md.inline(t))
        h = self.md.inline('[x](https://a.b/"onmouseover=alert(1))')
        self.assertIn('href="https://a.b/&quot;onmouseover=alert(1)"', h)
        self.assertIn('rel="noopener"', h)

    def test_link_com_parenteses_no_endereco(self):
        h = self.md.inline("[navios](https://www.ggarchives.com/OT/FleetLists/NavigazioneGeneraleItaliana(NGI).html).")
        self.assertIn('href="https://www.ggarchives.com/OT/FleetLists/NavigazioneGeneraleItaliana(NGI).html"', h)
        self.assertTrue(h.endswith("</a>."))

    def test_id_escapado_no_link_e_na_pagina_curta(self):
        self.assertIn('href="#/pessoa/Jo%27ao"', self.md.inline("[[Jo'ao]]"))
        dados = {"pessoas": {"Joao-d'Avila&Cia": {"n": "João <b>", "nasc": "1890"}}, "fotos": [], "apelidos": {}}
        g.paginas_pessoa(dados, "https://exemplo.github.io/arvore/")
        h = (self.raiz / "p" / "Joao-d'Avila&Cia.html").read_text(encoding="utf-8")
        self.assertIn('content="https://exemplo.github.io/arvore/p/Joao-d%27Avila%26Cia.html"', h)
        self.assertIn("João &lt;b&gt;", h)
        self.assertNotIn("<b>", h)


# --------------------------------------------------------------------------
class FichaMalFormada(Base):
    def test_ciclo_nao_trava(self):
        fichas = dict(BASICO)
        fichas["2-Lado-do-pai/Gaborim/Wal.md"] = "---\ntitle: Wal\n---\n## Família\n- **Pai:** [[Zeca]]\n"
        d, avisos = self.montar_a_parte(fichas)
        self.assertEqual(d["ahnen"]["8"], "Wal")
        self.assertNotIn("pai", d["pessoas"]["Wal"])
        self.assertTrue(any("Wal: pai (Zeca) fecha um ciclo" in a for a in avisos))

    def test_pessoa_pai_de_si_mesma(self):
        fichas = dict(BASICO)
        fichas["2-Lado-do-pai/Gaborim/Wal.md"] = "---\ntitle: Wal\n---\n## Família\n- **Pai:** [[Wal]]\n"
        d, avisos = self.montar_a_parte(fichas)
        self.assertNotIn("pai", d["pessoas"]["Wal"])
        self.assertTrue(any("fecha um ciclo" in a for a in avisos))

    def test_mesmo_nome_de_arquivo_em_duas_pastas(self):
        fichas = dict(BASICO)
        fichas["3-Lado-da-mae/Moreira/Zeca.md"] = "---\ntitle: Outro Zeca\n---\n"
        d = self.montar(fichas)
        self.assertEqual(d["pessoas"]["Zeca"]["n"], "Zeca")
        self.assertTrue(self.avisos("duas fichas com o mesmo nome de arquivo"))

    def test_frontmatter_sem_fechar(self):
        fichas = dict(BASICO)
        fichas["2-Lado-do-pai/Gaborim/Wal.md"] = (
            "---\ntitle: Wal\ngeracao: 3\n\n## O que se sabe\nNota: isto é texto.\n")
        d = self.montar(fichas)
        self.assertEqual(d["pessoas"]["Wal"]["n"], "Wal")
        self.assertIn("Nota: isto é texto.", d["pessoas"]["Wal"]["sabe"])
        self.assertTrue(self.avisos("não tem o '---' de fechar"))

    def test_arquivo_fora_do_utf8(self):
        fichas = dict(BASICO)
        fichas["2-Lado-do-pai/Gaborim/Wal.md"] = "---\ntitle: Wal José\n---\n## O que se sabe\nCafé.\n".encode("cp1252")
        d = self.montar(fichas)
        self.assertEqual(d["pessoas"]["Wal"]["n"], "Wal José")
        self.assertTrue(self.avisos("não está em UTF-8"))

    def test_ficha_vazia_e_secao_vazia(self):
        fichas = dict(BASICO)
        fichas["2-Lado-do-pai/Gaborim/Vazia.md"] = ""
        fichas["2-Lado-do-pai/Gaborim/Wal.md"] = "---\ntitle: Wal\n---\n## O que se sabe\n\n## Fontes\n"
        d = self.montar(fichas)
        self.assertEqual(d["pessoas"]["Vazia"]["n"], "Vazia")
        self.assertNotIn("sabe", d["pessoas"]["Wal"])

    def test_secao_repetida_soma(self):
        fichas = dict(BASICO)
        fichas["2-Lado-do-pai/Gaborim/Wal.md"] = "---\ntitle: Wal\n---\n## Fontes\n- Uma\n## O que se sabe\nX\n## Fontes\n- Outra\n"
        d = self.montar(fichas)
        self.assertEqual([d["fontes"][i] for i in d["pessoas"]["Wal"]["f"]], ["Uma", "Outra"])

    def test_nota_de_texto_faltando(self):
        d = self.montar(BASICO, notas={})
        self.assertEqual(d["paginas"]["historia"], {})
        self.assertEqual(d["chegadas"], [])
        self.assertTrue(self.avisos("faltou a nota Historia-da-Familia.md"))

    def test_link_para_ficha_que_nao_existe(self):
        fichas = dict(BASICO)
        fichas["2-Lado-do-pai/Gaborim/Wal.md"] = "---\ntitle: Wal\n---\n## Família\n- **Mãe:** [[Fantasma]]\n"
        d = self.montar(fichas)
        self.assertNotIn("mae", d["pessoas"]["Wal"])
        self.assertTrue(self.avisos("mae aponta para ficha que não existe (Fantasma)"))

    def test_filho_so_na_ficha_dos_pais(self):
        fichas = dict(BASICO)
        fichas["2-Lado-do-pai/Gaborim/Wal.md"] = "---\ntitle: Wal\n---\n## Família\n- **Filhos na árvore:** [[Zeca]], [[Marcelo]]\n"
        self.montar(fichas)
        self.assertTrue(self.avisos("Wal lista Marcelo entre os filhos"))
        self.assertFalse(self.avisos("Wal lista Zeca"))

    def test_pessoa_sem_ano_e_sem_pais(self):
        d = self.montar(BASICO)
        wal = d["pessoas"]["Wal"]
        self.assertNotIn("nasc", wal)
        self.assertNotIn("pai", wal)
        self.assertNotIn("mae", wal)
        self.assertEqual(d["stats"]["mais_antigo"], 1806)

    def test_sem_geracao_zero_avisa(self):
        fichas = dict(BASICO)
        fichas["1-Familia-proxima/Davi.md"] = fichas["1-Familia-proxima/Davi.md"].replace("geracao: 0", "geracao: x")
        self.montar(fichas)
        self.assertTrue(self.avisos("nenhuma ficha com 'geracao: 0'"))


# --------------------------------------------------------------------------
class Gravacao(Base):
    def rodar_main(self) -> subprocess.CompletedProcess:
        (self.ferr / "config.json").write_text('{"site_url": "https://exemplo.github.io/arvore/"}', encoding="utf-8")
        (self.raiz / "index.html").write_text('<meta property="og:url" content="">\n<script src="dados/arvore.js"></script>\n',
                                              encoding="utf-8")
        cod = ("import sys;sys.path.insert(0,sys.argv[1]);import gerar_dados as g;from pathlib import Path;"
               "g.FERR=Path(sys.argv[2]);g.RAIZ=Path(sys.argv[3]);sys.argv=['gerar_dados.py','--vault',sys.argv[4]];g.main()")
        return subprocess.run([sys.executable, "-c", cod, str(REPO / "ferramentas"), str(self.ferr), str(self.raiz),
                               str(self.vault_com(BASICO))], capture_output=True, text=True, timeout=60, encoding="utf-8",
                              env=dict(os.environ, PYTHONIOENCODING="utf-8"))

    def test_grava_quando_esta_limpo(self):
        r = self.rodar_main()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue((self.raiz / "dados" / "arvore.js").exists())
        self.assertTrue((self.raiz / "p" / "Zeca.html").exists())

    def test_textos_longos_saem_do_nucleo(self):
        r = self.rodar_main()
        self.assertEqual(r.returncode, 0, r.stderr)
        nucleo = (self.raiz / "dados" / "arvore.js").read_text(encoding="utf-8")
        textos = (self.raiz / "dados" / "textos.js").read_text(encoding="utf-8")
        self.assertTrue(textos.splitlines()[1].startswith("window.ARVORE_TEXTOS={"))
        d = json.loads(nucleo.splitlines()[1][len("window.ARVORE="):-1])
        t = json.loads(textos.splitlines()[1][len("window.ARVORE_TEXTOS="):-1])
        # no núcleo, só o título de cada página; o texto inteiro mora em textos.js
        for chave, pg in d["paginas"].items():
            self.assertNotIn("html", pg)
            self.assertEqual(pg.get("titulo"), t[chave].get("titulo"))
        self.assertIn("resolve_html", d)
        self.assertEqual(len(d["textos_v"]), 8)

    def test_separar_textos_guarda_titulo_e_lista_da_capa(self):
        dados = {"pessoas": {}, "paginas": {
            "historia": {"titulo": "História", "html": "<p>longo</p>"},
            "falta": {"titulo": "Falta", "html": '<h2 id="o-que-uma-pessoa-da-familia-resolve">R</h2><p>x</p><ol><li>Um</li></ol><h2>Mais</h2><ol><li>Dois</li></ol>'},
            "nomes": {}}}
        nucleo, txt = g.separar_textos(dados)
        self.assertEqual(nucleo["paginas"], {"historia": {"titulo": "História"}, "falta": {"titulo": "Falta"}, "nomes": {}})
        self.assertEqual(nucleo["resolve_html"], "<ol><li>Um</li></ol>")
        self.assertEqual(json.loads(txt), dados["paginas"])
        self.assertIn("html", dados["paginas"]["historia"])  # o original fica inteiro (p/ e cartões usam)

    def test_dado_proibido_para_sem_gravar_nada(self):
        (self.raiz / "fotos").mkdir()
        (self.raiz / "fotos" / "fotos.json").write_text(
            json.dumps([{"arquivo": "Zeca-1", "pessoas": ["Zeca"], "legenda": "Zeca, fone (67) 99999-1234"}]), encoding="utf-8")
        r = self.rodar_main()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("fotos/fotos.json", r.stdout)
        self.assertFalse((self.raiz / "dados").exists())
        self.assertFalse((self.raiz / "p").exists())
        self.assertNotIn("v=", (self.raiz / "index.html").read_text(encoding="utf-8"))


# --------------------------------------------------------------------------
class Determinismo(Base):
    def test_mesma_saida_com_outra_semente_de_hash(self):
        fichas = dict(BASICO)
        fichas["1-Familia-proxima/Irma.md"] = "---\ntitle: Irmã\n---\n## Família\n- **Pais:** [[Marcelo]], [[Ana]]\n"
        um = self.montar_a_parte(fichas, {"PYTHONHASHSEED": "1"})
        dois = self.montar_a_parte(fichas, {"PYTHONHASHSEED": "2"})
        self.assertEqual(json.dumps(um, ensure_ascii=False), json.dumps(dois, ensure_ascii=False))

    def test_versao_do_arquivo_ignora_fim_de_linha(self):
        (self.raiz / "js").mkdir()
        (self.raiz / "index.html").write_text('<script src="js/a.js?v=0"></script>', encoding="utf-8")
        versoes = []
        for fim in (b"\n", b"\r\n"):
            (self.raiz / "js" / "a.js").write_bytes(b"let a = 1;" + fim + b"let b = 2;" + fim)
            g.versao_arquivos("dados")
            versoes.append((self.raiz / "index.html").read_text(encoding="utf-8"))
        self.assertEqual(versoes[0], versoes[1])


if __name__ == "__main__":
    unittest.main()
