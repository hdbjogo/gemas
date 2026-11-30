# Gemas do Ik

Jogo de juntar pedras (estilo "combine 3") em web app (PWA): instala no iPhone pelo Safari → Compartilhar → **Adicionar à Tela de Início**, abre em tela cheia e funciona offline.

**Jogar:** https://hdbjogo.github.io/gemas/

- Arraste uma pedra (ou toque em duas vizinhas) para trocar e formar 3 ou mais iguais em linha
- 7 pedras, cada uma com cor **e** formato próprios (quadrado, hexágono, losango, triângulo, círculo, esmeralda, estrela), em três estilos: **acrílico** e **gelatina** (renderizados no Blender; as de gelatina têm **física de gelatina de verdade** — caem pela gravidade, batem, amassam, empurram as vizinhas, balançam com explosões e se ajeitam na casa — e carinhas que piscam, seguem o dedo e mudam de expressão) ou **lapidadas** (desenho vetorial)
- 7 temas de cor: Noite, Oceano, Floresta, Pôr do sol, Grafite, Claro e Doce (no menu, em "Tema")
- Sequências maiores valem mais (3 → 50, 4 → 120, 5 → 250…) e cada cascata multiplica os pontos (x2, x3…)
- Pedras especiais: **4 em linha** → raio (limpa linha/coluna), **L ou T** → bomba (explode em volta), **5 em linha** → estrela (some com uma cor inteira); trocar duas especiais entre si combina os efeitos
- Dois modos: **Clássico** (níveis, sem limite de jogadas; a partir do nível 6 entra a 7ª cor) e **Contra o tempo** (90 s)
- Dica (e dica automática quando fica parado), embaralha sozinho quando não há jogadas, sons sintetizados, vibração (Android)
- Recordes por modo e jogo salvo automaticamente

Arquivos: `index.html` (visual), `app.js` (desenho, animações, toque, sons), `game-core.js` (regras: sequências, especiais, queda), `soft.js` (física de corpo mole das gelatinas — só visual, a regra continua no grid), `sw.js` (offline — mude `CACHE` ao publicar mudanças), `manifest.webmanifest` + ícones.

**Pedras de acrílico e ícones** são gerados no Blender 5 (sem interface):

```bash
flatpak run org.blender.Blender -b --factory-startup --python-exit-code 1 -P $PWD/blender/gems.py -- --out $PWD/gems
flatpak run org.blender.Blender -b --factory-startup --python-exit-code 1 -P $PWD/blender/jelly.py -- --out $PWD/gems
flatpak run org.blender.Blender -b --factory-startup --python-exit-code 1 -P $PWD/blender/icon.py -- $PWD
```

`blender/gems.py` modela cada pedra (coroa lapidada, cinta e pavilhão) com material de acrílico (transmissão, IOR 1,49) e renderiza em Cycles com fundo transparente em `gems/acrylic-0..6.png`; `blender/jelly.py` faz as de gelatina (cantos arredondados, topo estufado, gelatina translúcida e brilhante) em `gems/jelly-0..6.png`; `blender/icon.py` monta os ícones com essas pedras. `icon.svg` é a versão vetorial antiga do ícone.
