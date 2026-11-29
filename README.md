# Gemas

Jogo de juntar pedras (estilo "combine 3") em web app (PWA): instala no iPhone pelo Safari → Compartilhar → **Adicionar à Tela de Início**, abre em tela cheia e funciona offline.

**Jogar:** https://hdbjogo.github.io/gemas/

- Arraste uma pedra (ou toque em duas vizinhas) para trocar e formar 3 ou mais iguais em linha
- 7 pedras, cada uma com cor **e** formato próprios (quadrado, hexágono, losango, triângulo, círculo, esmeralda, estrela)
- Sequências maiores valem mais (3 → 50, 4 → 120, 5 → 250…) e cada cascata multiplica os pontos (x2, x3…)
- Pedras especiais: **4 em linha** → raio (limpa linha/coluna), **L ou T** → bomba (explode em volta), **5 em linha** → estrela (some com uma cor inteira); trocar duas especiais entre si combina os efeitos
- Dois modos: **Clássico** (níveis, sem limite de jogadas; a partir do nível 6 entra a 7ª cor) e **Contra o tempo** (90 s)
- Dica (e dica automática quando fica parado), embaralha sozinho quando não há jogadas, sons sintetizados, vibração (Android)
- Recordes por modo e jogo salvo automaticamente

Arquivos: `index.html` (visual), `app.js` (desenho, animações, toque, sons), `game-core.js` (regras: sequências, especiais, queda), `sw.js` (offline — mude `CACHE` ao publicar mudanças), `manifest.webmanifest` + ícones (`icon.svg` é a fonte).
