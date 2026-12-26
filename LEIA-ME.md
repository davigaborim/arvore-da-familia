# Árvore da família

Site estático da árvore da família Gaborim Fernandes Pereira: 525 antepassados
em até 20 gerações e 19 parentes de hoje, com fonte e grau de certeza de cada
ligação. Feito para o GitHub Pages, sem build e sem framework.

A fonte da verdade **não está aqui**: está no vault, em
`Areas/Family-Tree-Davi/`. Este repositório só transforma aquelas notas em site.

## Ver a prévia

Da raiz deste repositório:

```
python ferramentas/gerar_dados.py
python -m http.server 8812
```

Para gerar de uma cópia da pasta da árvore (sem mexer no vault do disco),
`--vault` aponta para qualquer pasta que tenha `Areas/Family-Tree-Davi/`
dentro, por exemplo a exportada com `git archive origin/main Areas/Family-Tree-Davi`.

e abrir `http://localhost:8812/`. Também dá para abrir o `index.html` direto
(duplo clique): tudo funciona menos o mapa, que precisa de internet.

## Testes do gerador

```
python -m unittest discover -s ferramentas/testes -v
```

Sem internet e sem o vault: cada teste monta um vault pequeno numa pasta
temporária. Cobrem a peneira de dados pessoais (e as datas que ela não pode
comer), a chance conferida à mão (e a do `js/linha.js`, se houver `node`),
os apelidos, o escape do HTML, a ficha mal formada e a saída igual de uma
rodada para outra. `test_og.py` confere quando a imagem do link é refeita e,
se houver Edge ou Chrome, fotografa a capa de verdade (uns dez segundos).

## Linha do tempo, mapa do caminho e chance (`js/linha.js`)

- **Linha do tempo** (`#/arvore/tempo/<id>`): cada pessoa é uma bolinha no
  ano de nascimento, ligada aos pais. Ano estimado tem marca própria. Dá para
  arrastar, aproximar (roda do mouse, dois dedos ou as teclas + e −), tocar
  numa bolinha para abrir o painel e usar pelo teclado.
- **Mapa no perfil**: toda página de pessoa mostra a árvore inteira apagada
  com o caminho até Davi aceso. Quem chega por mais de uma linha (pedigree
  collapse, como Fernão Dias Paes, o Velho) acende todas. Parente de hoje
  acende a ligação pelos antepassados em comum; quem não é parente de sangue
  acende o caminho do parente mais próximo que é.
- **Chance de ser antepassado**: cada elo vale 98% (confirmado por registro),
  75% (provável, e também "contado pela família") ou 45% (hipótese). Numa
  linha só, multiplica. Com várias linhas,
  `a(pai) = 1 − Π (1 − q(filho→pai) · a(filho))`, com `a(Davi) = 1`.
- A forma do desenho muda com `data-direcao` no `<html>`: `a` anos na
  horizontal (vertical em tela estreita), `b` anos na vertical, `c` anel.
  Sem `data-direcao`, vertical.

<!-- previa:inicio · daqui até previa:fim sai quando ferramentas/escolher_direcao.py aplica a direção -->
## Escolher o visual e publicar

A página `previa/index.html` mostra a E em destaque e as outras quatro lado a
lado. A E (Leque, de 26/12) muda o jeito do site, não só o visual: a capa é a
árvore, aberta no leque, o menu fica com Árvore, Curiosidades e Pessoas
(`window.PAGINAS` no `index.html` da prévia) e as outras páginas viram links
dentro de Curiosidades (`#/curiosidades`, em `js/paginas.js`). O que muda no
JS vale só com `data-direcao="e"`. As outras são D (Álbum, feita depois que
o Davi achou o Atlas com cara de IA), A (Catálogo), B (Atlas) e C
(Explorador), cada uma com a referência, a linha do tempo, o perfil de Fernão
Dias Paes, o Velho, e o link para a prévia inteira.
Para abrir, rode `python -m http.server 8812` na raiz e entre em
`http://localhost:8812/previa/`, ou dê dois cliques no arquivo.

Em 25/12/2026 a B (Atlas) foi aplicada com `--manter-previa`: o site da
raiz está no Atlas, e as prévias seguem no ar em
`https://davigaborim.github.io/arvore-da-familia/previa/` até a escolha
final. Para trocar (no exemplo, para a A), no `main`:

1. `python ferramentas/escolher_direcao.py a --manter-previa` (mantém as
   prévias) ou `python ferramentas/escolher_direcao.py a` (decisão final:
   apaga `previa/` e o comando)
2. Conferir: `python -m http.server 8812` e `http://localhost:8812/`, no
   computador e no celular: a capa, a Árvore (abre na linha do tempo), uma
   pessoa e a busca.
3. `git add -A`, `git commit -m "Visual: direção A (Catálogo)"` e `git push`.
   O GitHub Pages atualiza o site em um ou dois minutos.

O comando, nesta ordem:

- copia `previa/<x>/estilo.css` para `css/direcao.css`;
- leva para o `index.html` da raiz o `data-direcao`, as fontes, a cor da
  barra do navegador, a marca do topo e o menu próprio (`window.PAGINAS`, só a E tem) da prévia, e liga o `css/direcao.css`
  depois do `css/site.css`;
- confere que a Árvore abre na Linha do tempo (`js/paginas.js`);
- passa as cores e as letras da direção para a `404.html`;
- copia `previa/<x>/og.jpg`, a imagem do link no visual da direção, para
  `img/og.jpg`;
- tira do LEIA-ME o que só vale enquanto há prévias e registra a direção em
  "Decisões de visual";
- roda o gerador, com o vault do disco ou o `--vault` que receber (o `?v=`
  do CSS novo sai certo, e o `img/og.jpg` é refeito se os números mudaram
  desde a prévia);
- apaga a pasta `previa/` e o próprio comando (com `--manter-previa`, os
  dois ficam).

Não faz commit nem push. Para desfazer antes do commit:
`git restore . && git clean -f css p`. Se o merge der conflito em
`dados/arvore.js`, `dados/textos.js` ou em `p/`, que são gerados, rode o gerador de novo e faça
o commit.

## Prévias dos três visuais (`previa/a`, `previa/b`, `previa/c`)

Cada prévia é o mesmo site com outra casca: `previa/<x>/index.html` carrega
`../../css/site.css`, o `estilo.css` da pasta e os mesmos JS da raiz
(`window.BASE = "../../"` acerta o caminho das fotos e de `p/`). Para abrir:
`python -m http.server 8812` na raiz e `http://localhost:8812/previa/a/`.
As miniaturas da página de comparação ficam em `previa/miniaturas/`, e a
imagem do link de cada direção em `previa/<x>/og.jpg` (o gerador a mantém
com os números em dia, como a da raiz).
<!-- previa:fim -->

## De onde vêm os dados

| No site | No vault (`Areas/Family-Tree-Davi/`) |
|---|---|
| Cada pessoa | uma ficha em `Pessoas/**/<id>.md` |
| Ramo da pessoa | a pasta onde a ficha está (`2-Lado-do-pai/Gaborim/...`) |
| Título da história de cada um | `Vida-de-Cada-Um.md` (o `###` acima do link da pessoa) |
| História, chegada, a vida de cada um, pessoas conhecidas | as notas de mesmo nome |
| O que falta descobrir | `Duvidas-da-Arvore.md` |
| Fontes | `Fontes-da-Arvore.md` e a seção Fontes de cada ficha |
| Fotos | `fotos/fotos.json` **neste repositório** (as imagens não vão para o vault) |
| Coordenadas do mapa | `ferramentas/lugares.json` (cache; corrigível à mão) |
| Nome e texto de cada ramo | `ferramentas/ramos.json` |

O `dados.js` do artefato antigo, as fichas e o `Arvore.ged` saíram do mesmo
trabalho de pesquisa. As fichas são as mais completas (têm o grau de certeza
de cada elo, "Como era a época", "Por que é lembrado" e as fontes com link) e
são o que se edita no Obsidian, então o gerador lê só elas e as notas de texto.
O GEDCOM fica como exportação para outros programas e não é lido.

`ferramentas/gerar_dados.py` lê tudo isso e grava:

- `dados/arvore.js`: o núcleo dos dados que o site usa (`window.ARVORE = {...}`),
  baixado em toda página;
- `dados/textos.js`: os textos longos de História, chegada, vidas, nomes,
  Fontes e O que falta (`window.ARVORE_TEXTOS`). O `js/paginas.js` só baixa
  este arquivo quando uma dessas páginas abre, por `<script>` (e não `fetch`)
  para funcionar também direto do disco. O `?v=` dele vem no núcleo
  (`textos_v`), e a lista curta da capa fica no núcleo (`resolve_html`);
- `p/<id>.html`: uma página curta por pessoa, que só redireciona para
  `#/pessoa/<id>`. Existe para o link mandado no WhatsApp mostrar o nome, as
  datas e o retrato na prévia;
- as tags `og:` do `index.html`, com o endereço de `ferramentas/config.json`;
- `img/og.jpg`, a imagem do link do site, quando os números da capa mudam
  (veja "Imagem do link do site").

Nada disso se edita à mão: muda a ficha e roda o gerador.

## Acrescentar ou corrigir uma pessoa

1. No vault, copie uma ficha parecida para a pasta do ramo certo e mude o
   nome do arquivo (sem acento, com hífen; é o id da pessoa e o fim do link).
2. Preencha o frontmatter (`title`, `parentesco`, `geracao`, `nascimento`,
   `morte`, `certeza`) e as seções. O gerador entende:
   - no topo: `- **Nascimento:** 1891, Rio Mau, Vila do Conde, Portugal`,
     `- **Morte:**`, `- **Outros lugares:**`, `- **Por que é lembrado:**`;
   - em `## Família`: `Pai`, `Mãe`, `Pais`, `Marido`, `Esposa`, `Casou com`,
     `Filhos na árvore`, `Filhos`, `Irmãos` (com `[[wikilinks]]`) e
     `Outros filhos conhecidos` (texto). A certeza do elo vai entre
     parênteses depois do link: `[[Joaquim-Fernandes-Trovao|Joaquim]] (provável)`;
   - `## O que se sabe`, `## Como era a época`, `## Certeza` e `## Fontes`.
3. Ligue a pessoa nova pela ficha do filho (`Pai:`/`Mãe:`): é esse elo que
   conta na árvore. Filhos, irmãos e cônjuges o gerador completa nos dois
   sentidos. Se só a ficha dos pais tiver o filho em `Filhos na árvore:`, ele
   avisa.
4. Rode `python ferramentas/gerar_dados.py`. Ele avisa se algum link aponta
   para ficha que não existe, se apareceu uma pasta de ramo sem nome em
   `ramos.json` e se tirou algum dado proibido (abaixo). Ficha mal formada
   (sem o `---` de fechar, fora do UTF-8, com o mesmo nome de outra, ou que
   faz alguém antepassado de si mesmo) também gera aviso, e o resto segue.
5. Renomeou uma ficha? Ponha `"id-antigo": "id-novo"` em
   `ferramentas/apelidos.json` para o link antigo continuar abrindo. O
   gerador avisa quando um `p/<id>.html` some sem apelido.
6. Lugar de nascimento novo: `python ferramentas/gerar_dados.py --geocodificar`
   busca a coordenada no OpenStreetMap (só o nome do lugar é enviado) e guarda
   em `ferramentas/lugares.json`. Se o ponto cair errado, troque ali o
   `[lat, lon]`; `null` deixa o lugar só na lista.

Graus de certeza que o site entende (no frontmatter e nos elos): `confirmado`
(ou "confirmado por registro"), `provável`, `hipótese` (ou "só hipótese"),
`confirmado pela família` e `contado por ...`.

## Imagem do link do site (`img/og.jpg`)

É a imagem que aparece quando o endereço do site é colado no WhatsApp: a
própria capa em 1200 × 630 (título, o resumo com os números, a barra de
certeza e o leque), sem o topo e sem os botões. `ferramentas/og.py` abre a
capa no Edge ou no Chrome sem janela, com um perfil temporário, e grava o JPG.
Os números vêm do `dados/arvore.js`, pelo mesmo JS da capa.

O gerador chama o `og.py` no fim de cada rodada. O JPG guarda no comentário a
direção visual e os números que mostra, e só é refeito quando um dos dois
muda (uns dez segundos). `--og` refaz mesmo assim (por exemplo, depois de
mexer no CSS da capa) e `--sem-og` não mexe na imagem. Sem Edge, Chrome ou
Pillow, o gerador avisa e deixa a imagem como está; o caminho de outro
navegador vai em `ARVORE_NAVEGADOR`. À mão: `python ferramentas/og.py`
(`--forcar` refaz tudo).

## Imagem de prévia por pessoa (opcional)

`python ferramentas/gerar_dados.py --cartoes` desenha, para cada pessoa, um
cartão de 600 × 315 (nome, parentesco, datas, chance e o caminho até Davi) em
`img/p/<id>.png`, e o `p/<id>.html` passa a usá-lo como imagem do link no
WhatsApp. Não usa serviço externo (só o Pillow e uma fonte do sistema). Pesa
uns 4,5 MB para as 545 pessoas e leva meio minuto; só reescreve o cartão que
mudou, mas uma mudança de certeza perto de Davi muda a chance de muita gente
de uma vez. Por isso fica desligado; quem tem retrato continua com o retrato.

## Acrescentar uma foto

```
python ferramentas/adicionar_foto.py FOTO.jpg --pessoa Marina-Gaborim-Moreira \
    --legenda "Marina no casamento da filha" --ano 1998 --retrato --recorte 0.30,0.08,0.35,0.45
```

- `--pessoa` aceita várias pessoas (`--pessoa A,B` ou repetido). A primeira dá
  nome ao arquivo.
- `--retrato` usa a foto como retrato oval da primeira pessoa. Sem ele, a
  primeira foto de quem ainda não tem retrato vira o retrato.
- `--recorte x,y,largura,altura` marca o rosto (frações de 0 a 1 ou pixels).
  O script acerta para 4:5. Sem recorte, sai do centro, um pouco acima.
- `--girar 90`, `--credito "Acervo de ..."`.
- Remover: `python ferramentas/adicionar_foto.py --remover Marina-Gaborim-Moreira-1`.

O script gira pela orientação da câmera, **apaga os metadados (GPS e
aparelho)**, grava grande (até 1600 px), média (800 px) e retrato (320 × 400)
em AVIF, WebP e JPG, registra em `fotos/fotos.json` e roda o gerador. Uma foto
de celular costuma ficar entre 150 e 400 KB somando os nove arquivos.
Precisa do Pillow com AVIF (`python -m pip install -U pillow`, versão 11.2+).

## Privacidade

- Tudo aberto, inclusive vivos com data, por decisão do Davi.
- Fora dos buscadores: `<meta name="robots" content="noindex">` em todas as
  páginas e `robots.txt` com `Disallow: /`. Quem tem o link abre.
- O gerador **tira** CPF (com ou sem pontuação), RG, CNH, título de eleitor,
  NIS/PIS, passaporte, e-mail, telefone (com ou sem parênteses, do Brasil ou
  de fora), CEP e endereço com número de qualquer texto que vai para o site e
  avisa no terminal. Antes de gravar, varre inteiro tudo o que vai ser escrito
  (e os JSON de `fotos/` e `ferramentas/`, que o Pages também publica) e, se
  sobrar algum desses dados, **para com erro sem gravar nada**. A peneira é
  por padrão de texto: um dado escrito de um jeito estranho pode passar, e
  telefone fixo sem DDD (`3345-6789`) fica de fora de propósito, porque tem
  a cara de um período como `1806-1834`. Antes de publicar, leia os avisos.
- Ficaram de fora de propósito: `Arquivo-de-Documentos-da-Familia.md` e
  `Como-Pedir-Certidoes.md` (números de assento e de livro, úteis para pedir
  certidão, não para o site).
- Ficam no site: nomes de rua de antepassados mortos, sem número (por exemplo
  a avenida onde Helena e José moravam em 1950), e números de assento citados
  nas fontes, que são referência de arquivo.

## Arquivos

```
index.html            casca: topo, menu, rodapé; o resto é montado pelo JS
404.html              página de erro do GitHub Pages
robots.txt, .nojekyll
css/site.css          visual de base (claro e escuro)
css/direcao.css       visual da direção escolhida, carregado depois do site.css
js/comum.js           dados, datas, retrato oval, busca (com outras grafias), menu, tema, compartilhar
js/linha.js           linha do tempo, mapa do caminho no perfil, chance de ser antepassado
js/arvore.js          desenhos: antepassados em caixas, família em volta, leque
js/paginas.js         rotas (#/...) e páginas
dados/arvore.js       GERADO (núcleo: pessoas, ramos, fontes, lugares)
dados/textos.js       GERADO (textos longos, baixados só nas páginas de texto)
p/*.html              GERADO
fotos/                imagens otimizadas + fotos.json
img/                  favicon e imagem do link (og.jpg, refeita pelo gerador)
ferramentas/          gerar_dados.py, og.py, adicionar_foto.py, config.json, ramos.json, lugares.json, apelidos.json
ferramentas/testes/   testes do gerador (unittest)
previa/a, b, c        prévias dos três visuais (casca + estilo.css)
previa/index.html     as três lado a lado, com as miniaturas de previa/miniaturas/
ferramentas/escolher_direcao.py   aplica a direção escolhida (sai junto com previa/)
```

Endereços do site: `#/`, `#/arvore/tempo/<id>`, `#/arvore/caixas/<id>`, `#/arvore/familia/<id>`,
`#/arvore/leque/<id>`, `#/pessoa/<id>`, `#/pessoas`, `#/ramos`,
`#/ramo/<ramo>`, `#/historia`, `#/historia/chegada`, `#/historia/vidas`,
`#/historia/nomes`, `#/lugares`, `#/fotos`, `#/fontes`, `#/falta`. Links
antigos do artefato (`#p-12`) ainda abrem a pessoa certa.

## Decisões de visual

<!-- visual:inicio · ferramentas/escolher_direcao.py troca este trecho pela direção escolhida -->
- Direção escolhida: **B, Atlas**, aplicada em 25/12/2026.
  Referência: o *Atlas Maior*, de Joan Blaeu (Amsterdã, 1662 a 1665), e, no
  modo escuro, o *Atlas Coelestis*, de Johann Gabriel Doppelmayr (1742).
  Pergaminho e tinta sépia, azul-marinho e creme no modo escuro; letras IM
  Fell English e EB Garamond. Na linha do tempo, os anos correm na
  vertical, com o mais antigo em cima.
- O visual da direção fica em `css/direcao.css`, carregado depois do
  `css/site.css` (o visual de base, verde, de livro de registro). O que ele
  troca, como o formato do retrato, as cores do carimbo e as das linhas dos
  avós, vale por cima do que está descrito abaixo.
<!-- visual:fim -->
- **Retrato oval** para todo mundo, como as molduras de foto antiga. Sem foto,
  as iniciais em itálico no mesmo oval, nunca um buraco.
- **Carimbo** de cartório na página da pessoa para o grau de certeza: verde
  (confirmado), violeta (provável), cinza tracejado (hipótese), ocre (contado
  pela família). Nas linhas da árvore: cheia, tracejada, pontilhada.
- Cores do leque e dos ramos = os quatro avós (azul, violeta, vermelho, verde),
  mais forte quanto mais provada a ligação. Mesma lógica do artefato antigo.
- Dos oito desenhos do artefato ficaram três: Antepassados (as caixas, que
  eram a melhor parte), Família em volta de uma pessoa e Leque.
- Sem eyebrow acima de título, sem animação de entrada, menu só com páginas,
  cantos redondos, claro e escuro, zero emoji.

## Acessibilidade

Conferida em 25/12/2026 nas três prévias, em 390 px e em 1440 px, no claro e
no escuro, com o axe e o Lighthouse. O que o código garante e não pode se
perder numa mudança:

- Foco visível em tudo que recebe Tab. Regra de direção que usa `outline`
  como enfeite (o filete do cartão da B) precisa de um `:focus-visible`
  próprio depois dela, e o anel tem de dar 3:1 com o fundo nos dois temas
  (na C, a variável `--foco`).
- O leque é uma parada só do Tab. As setas andam dentro dele: para cima os
  pais, para baixo o filho, para os lados a mesma geração, Home volta ao
  centro e Enter abre a pessoa.
- O nome dentro de cada setor do leque tem 4,5:1 com a cor do setor: o
  `js/arvore.js` escolhe entre branco e tinta e, se nenhum passa, puxa a
  tinta mais escura do tema para o preto.
- Menu, busca de tela cheia e visor de foto deixam o resto da página `inert`
  enquanto estão abertos.
- Os botões de ícone do topo têm 44 px de área de toque mesmo quando o flex
  os encolhe (`.topo .ico::before`).
- O rodapé nasce com `hidden` e o `rota()` o mostra depois de montar a
  página; sem isso ele aparecia no meio da tela e pulava para o fim (CLS).
- Na Árvore, o h1 sai só da tela no celular, nunca com `display: none`.

## Publicar

O site está no ar desde 24/12/2026 em
https://davigaborim.github.io/arvore-da-familia/, pelo GitHub Pages do
repositório público `davigaborim/arvore-da-familia`, a partir da raiz do
`main`. Fica fora dos buscadores (ver "Privacidade"), mas quem tem o link abre.

Para publicar uma mudança:

1. Rodar `python ferramentas/gerar_dados.py` e ler os avisos (link para ficha
   que não existe, dado proibido, imagem do link que não foi refeita).
2. Conferir em `python -m http.server 8812` e `http://localhost:8812/`.
3. Commit no `main` e `git push`. O Pages atualiza o site em um ou dois
   minutos.
4. Conferir no endereço do site que `index.html`, `dados/arvore.js`,
   `dados/textos.js`, `css/site.css` e um `p/<id>.html` respondem, e colar o link de uma pessoa
   no WhatsApp para ver a prévia.

O `site_url` de `ferramentas/config.json` tem de continuar igual ao endereço
do Pages; se o repositório mudar de nome ou ganhar domínio próprio, troque-o
e rode o gerador, senão a prévia do link no WhatsApp quebra.

## Detalhes que costumam morder

- O `?v=` dos `<script>` e do CSS no `index.html` (e nas prévias) é o resumo
  de cada arquivo, posto pelo gerador. Mudou JS ou CSS: rode o gerador antes
  de publicar, senão o celular de quem já abriu fica com o antigo.
- O nome do arquivo da ficha é o id. Renomear a ficha quebra os links antigos
  daquela pessoa (o site mostra "Pessoa não encontrada").
- Duas pessoas com o mesmo nome precisam de arquivos diferentes; o vault usa o
  ano no fim (`Giuseppe-Ziviani-1865`), e o site tira esse sufixo do nome
  mostrado.
- O mapa usa os mosaicos do OpenStreetMap e o Leaflet do unpkg (com SRI); sem
  internet, a lista de lugares continua.
- `.nojekyll` precisa ficar: sem ele o Pages ignora pastas e arquivos que
  começam com `_` ou ponto.
