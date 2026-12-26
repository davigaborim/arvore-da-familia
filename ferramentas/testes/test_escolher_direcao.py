"""Testes de ferramentas/escolher_direcao.py, sem o gerador e sem git.

Da raiz do repositório:
    python -m unittest discover -s ferramentas/testes -v

Cada teste copia o index.html, a 404.html, o js/paginas.js, o LEIA-ME e as
prévias para uma pasta temporária e aplica a direção lá. O repositório não
muda. O comando apaga este arquivo junto com a pasta previa/, porque depois
da escolha não há mais o que testar.
"""
from __future__ import annotations

import re
import shutil
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "ferramentas"))
import escolher_direcao as ed  # noqa: E402

HOJE = date(2026, 12, 25)
FONTE = {"a": "Libre+Caslon+Text", "b": "IM+Fell+English", "c": "IBM+Plex+Sans"}


@unittest.skipUnless((REPO / "previa" / "a" / "estilo.css").is_file(), "sem a pasta previa/")
class EscolherDirecao(unittest.TestCase):
    def setUp(self):
        self.raiz = Path(tempfile.mkdtemp(prefix="direcao-"))
        self.addCleanup(shutil.rmtree, self.raiz, ignore_errors=True)
        for rel in ("index.html", "404.html", "js/paginas.js", "LEIA-ME.md"):
            (self.raiz / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(REPO / rel, self.raiz / rel)
        for x in "abc":
            (self.raiz / "previa" / x).mkdir(parents=True)
            for nome in ("index.html", "estilo.css", "og.jpg"):
                shutil.copy(REPO / "previa" / x / nome, self.raiz / "previa" / x / nome)
        (self.raiz / "img").mkdir()
        (self.raiz / "img" / "og.jpg").write_bytes(b"imagem antiga")
        (self.raiz / "previa" / "index.html").write_text("comparação", encoding="utf-8")

    def ler(self, rel):
        return (self.raiz / rel).read_text(encoding="utf-8")

    def ler_bytes(self, rel):
        return (self.raiz / rel).read_bytes()

    def aplicar(self, letra):
        return ed.aplicar(self.raiz, letra, gerar=False, hoje=HOJE)

    def test_b_completa(self):
        self.aplicar("b")
        h = self.ler("index.html")
        pv = (REPO / "previa" / "b" / "index.html").read_text(encoding="utf-8")
        self.assertIn('data-direcao="b"', h)
        self.assertEqual(h.count("data-direcao"), 1)
        self.assertIn("IM+Fell+English", h)
        self.assertNotIn("Alegreya", h)
        tema = re.search(r'<meta name="theme-color" content="[^"]*">', pv).group(0)
        self.assertIn(tema, h)
        marca = re.search(r'<a class="marca"[^>]*>\s*(<svg[\s\S]*?</svg>)', pv).group(1)
        self.assertIn(marca, h)
        # o CSS da direção vem logo depois do site.css, que continua lá
        self.assertRegex(h, r'href="css/site\.css[^"]*">\s*<link rel="stylesheet" href="css/direcao\.css[^"]*">')
        self.assertNotIn("../../", h)
        self.assertNotIn("window.BASE", h)
        # o título da raiz não leva o "prévia B"
        self.assertNotIn("prévia", h)

        css = self.ler("css/direcao.css")
        self.assertTrue(css.startswith("/* Direção B (Atlas), escolhida em 25/12/2026"))
        self.assertIn("Carrega depois de css/site.css", css)
        self.assertIn((REPO / "previa" / "b" / "estilo.css").read_text(encoding="utf-8").split("\n", 8)[-1], css)

        e404 = self.ler("404.html")
        self.assertIn("background:#efe3c8", e404)
        self.assertIn("EB Garamond", e404)
        self.assertNotIn("#eef1ec", e404)

        # a imagem do link da direção B vira a do site
        self.assertEqual(self.ler_bytes("img/og.jpg"), (REPO / "previa" / "b" / "og.jpg").read_bytes())

        self.assertFalse((self.raiz / "previa").exists())

        leia = self.ler("LEIA-ME.md")
        self.assertNotIn("previa", leia)
        self.assertNotIn("escolher_direcao", leia)
        self.assertNotIn("<!--", leia)
        self.assertIn("Direção escolhida: **B, Atlas**, aplicada em 25/12/2026.", leia)
        self.assertIn("css/direcao.css       visual da direção escolhida", leia)
        self.assertNotIn("Alegreya (títulos", leia)
        self.assertIn("**Retrato oval**", leia)  # o resto das decisões fica

    def test_as_tres(self):
        for x in "abc":
            with self.subTest(direcao=x):
                if x != "a":
                    self.setUp()
                self.aplicar(x.upper() if x == "c" else x)
                h = self.ler("index.html")
                self.assertIn(f'data-direcao="{x}"', h)
                self.assertIn(FONTE[x], h)
                self.assertTrue((self.raiz / "css" / "direcao.css").is_file())

    def test_segunda_vez_para(self):
        self.aplicar("a")
        with self.assertRaisesRegex(ed.Falha, "já foi aplicada"):
            self.aplicar("c")
        self.assertIn('data-direcao="a"', self.ler("index.html"))

    def test_manter_previa_deixa_trocar_depois(self):
        msgs = ed.aplicar(self.raiz, "b", gerar=False, hoje=HOJE, manter_previa=True)
        self.assertIn("As prévias ficaram em previa/ (--manter-previa).", msgs)
        self.assertTrue((self.raiz / "previa" / "a" / "estilo.css").is_file())
        self.assertIn('data-direcao="b"', self.ler("index.html"))
        self.assertIn("Direção escolhida: **B, Atlas**", self.ler("LEIA-ME.md"))
        ed.aplicar(self.raiz, "c", gerar=False, hoje=HOJE, manter_previa=True)
        leia = self.ler("LEIA-ME.md")
        self.assertIn("Direção escolhida: **C, Explorador**", leia)
        self.assertNotIn("**B, Atlas**", leia)
        # e dá para rodar de novo com outra letra, sem duplicar o css/direcao.css
        ed.aplicar(self.raiz, "a", gerar=False, hoje=HOJE)
        h = self.ler("index.html")
        self.assertIn('data-direcao="a"', h)
        self.assertEqual(h.count('href="css/direcao.css'), 1)
        self.assertTrue(self.ler("css/direcao.css").startswith("/* Direção A (Catálogo)"))
        self.assertFalse((self.raiz / "previa").exists())

    def test_peca_faltando_nao_grava_nada(self):
        idx = self.raiz / "index.html"
        h = re.sub(r'<meta name="theme-color" content="[^"]*">\n', "", self.ler("index.html"))
        idx.write_text(h, encoding="utf-8")
        leia = self.ler("LEIA-ME.md")
        with self.assertRaisesRegex(ed.Falha, "theme-color"):
            self.aplicar("b")
        self.assertEqual(self.ler("index.html"), h)
        self.assertEqual(self.ler("LEIA-ME.md"), leia)
        self.assertFalse((self.raiz / "css" / "direcao.css").exists())
        self.assertEqual(self.ler_bytes("img/og.jpg"), b"imagem antiga")
        self.assertTrue((self.raiz / "previa" / "b" / "estilo.css").is_file())

    def test_arvore_abre_na_linha_do_tempo(self):
        js = self.raiz / "js" / "paginas.js"
        antigo = js.read_text(encoding="utf-8")
        self.assertIn('? partes[0] : E ? "leque" : "tempo"', antigo)
        js.write_text(antigo.replace('? partes[0] : E ? "leque" : "tempo"', '? partes[0] : E ? "leque" : "caixas"'), encoding="utf-8")
        msgs = self.aplicar("a")
        self.assertIn('? partes[0] : E ? "leque" : "tempo"', js.read_text(encoding="utf-8"))
        self.assertTrue(any("passou a abrir na Linha do tempo" in m for m in msgs))

    def test_menu_proprio_da_direcao(self):
        raiz = '<html lang="pt-BR">\n<meta name="theme-color" content="#000">\n<link rel="stylesheet" href="https://fonts.googleapis.com/a">\n<link rel="stylesheet" href="css/site.css?v=1">\n<script>\n  // tema antes de pintar\n</script>\n<a class="marca" href="#/"><svg>x</svg></a>'
        pv = '<meta name="theme-color" content="#ffcf33">\n<link rel="stylesheet" href="https://fonts.googleapis.com/b">\n<script>window.BASE = "../../";\n  window.PAGINAS = [["#/", "Árvore"]];</script>\n<a class="marca" href="#/"><svg>y</svg></a>'
        h = ed.novo_index(raiz, pv, "e")
        self.assertIn('<script>window.PAGINAS = [["#/", "Árvore"]];</script>\n<script>\n  // tema antes de pintar', h)
        self.assertNotIn("BASE", h)
        sem = ed.novo_index(h, pv.replace('\n  window.PAGINAS = [["#/", "Árvore"]];', ""), "a")
        self.assertNotIn("PAGINAS", sem)
        self.assertEqual(ed.novo_index(h, pv, "e").count("PAGINAS"), 1)

    def test_sem_og_da_previa_avisa(self):
        (self.raiz / "previa" / "c" / "og.jpg").unlink()
        msgs = self.aplicar("c")
        self.assertTrue(any("não há previa/c/og.jpg" in m for m in msgs))
        self.assertEqual(self.ler_bytes("img/og.jpg"), b"imagem antiga")

    def test_letra_errada(self):
        with self.assertRaisesRegex(ed.Falha, "desconhecida"):
            self.aplicar("x")


if __name__ == "__main__":
    unittest.main()
