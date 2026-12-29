# Regras operacionais implementadas

Cada regra existe em **um único lugar** no código. Entre parênteses está o arquivo responsável.

## Endereços (`frontend/js/domain/physical.js`)
- O formato é `RR.PP.AA` (rua, posição, altura), com zeros à esquerda preservados. Entradas como `3.21.5` ou `03-21-05` são normalizadas para `03.21.05`.
- As alturas vão de `00` a `06`. Altura acima de 06 é erro de importação.
- A **Rua 07** fica fora das consultas, mapas, ocupação, estoque operacional e contagem de vazios. Os registros continuam guardados internamente e nos backups.
- **Mapa do pulmão** (início e fim de cada rua, lado ímpar e lado par):

  | Rua | Lado ímpar | Lado par | Altura inicial |
  |---|---|---|---|
  | 01 | 01.01.01 a 01.51.01 | 01.02.01 a 01.52.04 | 01 |
  | 02 | 02.01.00 a 02.51.04 | 02.02.00 a 02.52.04 | 00 |
  | 03 | 03.01.00 a 03.51.04 | 03.02.00 a 03.38.00 | 00 |
  | 04 | 04.01.00 a 04.37.00 | 04.02.00 a 04.40.00 | 00 |
  | 05 | 05.01.01 a 05.39.01 | 05.02.01 a 05.40.01 | 01 |
  | 06 | 06.01.01 a 06.39.01 | 06.02.01 a 06.40.01 | 01 |

  Todas as posições vão até a altura 06. São 1.672 endereços no total.
- **Posições que começam na altura 04** (só existem 04, 05 e 06): Rua 01: 50 e 52 · Rua 02: 49, 50, 51 e 52 · Rua 03: 49 e 51 (ímpar), 22 e 24 (par) · Rua 04: 21 a 24 · Rua 05: 21 a 24 · Rua 06: 21 e 23. No mapa, as alturas que não existem ficam em branco e nunca contam como vaga ou destino.
- Registro com endereço fora do mapa é guardado, mas não aparece nas consultas. A revisão da importação avisa quando isso acontece.

## Palete fechado (`frontend/js/domain/analysis.js`)
- **Palete fechado** é um endereço com **um único produto** (um código) com saldo. O mapa mostra “Palete fech.” e o ícone ▣ em azul mais escuro; a janela do endereço também informa.
- Filtros: mapa do pulmão (“Somente palete fechado” e “Palete fechado em altura irregular”), Produtos e Alertas e sugestões (“Somente palete fechado”).
- **Palete fechado em altura irregular**: sequência 1 em 05/06 ou sequência 5+ abaixo da altura permitida, num palete fechado.

## Vazios (`frontend/js/domain/analysis.js`)
- Um endereço do mapa é **vazio** quando, no último relatório aplicado, não tem nenhum registro com saldo. Linhas com saldo zero não esvaziam um endereço que tem outro produto com saldo.
- A contagem é por **endereço distinto**. A Rua 07 fica de fora. A página de vazios mostra um mapa só com os endereços vazios.
- Categorias: **área de controlados**, **endereço fixo** e **demais**. A soma das três é igual ao total. Um endereço fixo dentro da área de controlados conta como *controlados*.
- Antes da primeira importação, nenhum endereço é tratado como vazio.

## Controlados
- **Área de controlados** (endereço): Rua 03, lados ímpar e par, alturas 02 a 06, respeitando as exceções físicas (49, 51, 22 e 24 só têm 04 a 06).
- **Produto controlado** (classificação): código incluído no cadastro *Controlados → Produtos classificados como controlados*, código da aba **CONTROLADO** do cadastro fixo (quando a opção é marcada na importação), ou coluna Grupo/Controlado do relatório com o valor “CONTROLADO(S)”. **A classificação nunca é deduzida da localização.**
- Um produto controlado com saldo fora da área gera um aviso próprio. O próprio endereço fixo do produto não gera esse aviso.

## Sequência
- Vale a sequência informada na planilha. Ela **não é recalculada** por validade, quantidade ou lote. Precisa ser um inteiro positivo; ausente ou inválida é erro de importação e nunca vira 1.
- **Alturas permitidas por sequência**:

  | Sequência | Produtos em geral | Controlados |
  |---|---|---|
  | 1 | não pode ficar em 05 e 06 | não pode ficar em 05 e 06 |
  | 2 | qualquer altura | qualquer altura |
  | 3 e 4 | da altura 03 em diante | qualquer altura |
  | 5 | da altura 04 em diante | qualquer altura |
  | 6 ou mais | somente 05 e 06 | qualquer altura |

- **Alerta de sequência**: somente sequência 5 ou maior, com saldo, na altura 04 ou abaixo e fora da altura permitida (sequência 5 em 00–03; 6 ou mais em 00–04). Produtos controlados não geram esse alerta.
- **Sequência 1 em altura irregular** (05 e 06) também é **alerta**: o endereço aparece como irregular no mapa e na lista de alertas. Tem tabela própria na página de sequência e indicador no Dashboard, e aparece nas sugestões com prioridade máxima. As outras regras da tabela orientam os destinos sugeridos.
- Arquivo sem coluna de sequência (ex.: PDF do WMS): a sequência fica “sem sequência”. A revisão exige complementar na grade ou confirmar a aplicação sem ela.

## Endereços fixos
- Colunas: **CODIGO/COD** (código), **DESCRIÇÃO** (nome) e **ENDEREÇO.FIXO/END FIXO** (endereço fixo do *pulmão*), além de Obs, opcional. A coluna END.FLOWRACK do arquivo é reconhecida (para não ser confundida com o endereço fixo) e guardada, mas não aparece em nenhuma tela.
- Arquivo com várias abas: todas as abas com código e endereço fixo são lidas (ex.: CONTROLADO, RUA 1, RUA 2, RUA 3). Vínculos repetidos em outra aba entram uma vez. Abas sem essas colunas são ignoradas e listadas. Linhas de título, como “NOVOS ENDEREÇOS”, são ignoradas.
- O cadastro só muda por edição, importação explícita (mesclar ou substituir) ou restauração de backup. Ele **não** muda ao importar estoque.
- **Produto incorreto no fixo**: há produto com saldo diferente do esperado. A tela mostra o endereço, os produtos encontrados (registros repetidos somados), o produto esperado, se ele está ausente ou também presente, e **todas as localizações do código esperado em sequência 1 com saldo positivo**, com a quantidade de cada uma. Outras sequências nunca entram nessa lista. Se não houver nenhuma, isso é informado.
- **Endereço fixo vazio**: nenhum produto no fixo. O sistema mostra **onde pegar o produto**, sempre com o **lote** e a sequência:
  1. o produto correto em **sequência 1**, no endereço com a **maior quantidade** (v9.8.0); no empate, alturas 05/06 e depois o mais próximo. A **2ª opção** lista os outros endereços com o mesmo lote, validade e sequência, da maior para a menor quantidade;
  2. sem sequência 1 em outro local, o produto correto na **menor sequência disponível** (2, depois 3, 4…);
  3. sem o produto em nenhum local, **outro produto em sequência 1 nas alturas 05/06**, de preferência um **palete fechado**, para ocupar o fixo **temporariamente** até o produto correto voltar. Cada local é sugerido para um único fixo, e a área de controlados só recebe produto controlado (e vice-versa).

  Outro endereço fixo do mesmo produto nunca é usado como origem. “Pegar em” mostra endereço, quantidade, sequência e lote (sem o código; no temporário, o nome do outro produto). “Outros locais” lista **todos** os demais locais em **sequência 1** e **todos** os de **sequência 2**, com a quantidade (v9.8.0); sem sequência 2, só os de sequência 1 — agrupados por lote, com o lote escrito uma vez e cada endereço separado.
- Na página de endereços fixos, os alertas ficam em destaque: **outro produto no fixo** em vermelho cheio e **fixo vazio** em laranja cheio; os quadros do topo e o filtro “Mostrar” exibem só os fixos com alerta, só vazios, só outro produto ou só corretos.
- A página de endereços fixos mostra o **mapa do pulmão completo** (todas as alturas) **só das ruas que têm endereço fixo**, com destaque nos fixos, coloridos pela situação: correto, vazio (com o local de onde pegar) e outro produto. Os demais endereços aparecem esmaecidos.
- **Fixos sem produto correto**: fixos válidos onde o produto esperado não tem saldo.

## Fora do endereço correto
Cada tipo é listado separadamente: produto incorreto no fixo e controlado fora da área. A irregularidade de sequência tem página própria.

## Lotes em vários endereços
Agrupa por código, **lote, validade e sequência**: só esses são os mesmos produtos. Mostra os grupos com saldo em **mais de um endereço distinto**; várias linhas no mesmo endereço contam como um endereço. Quando o produto tem endereço fixo, a tela avisa e mostra o fixo. O cálculo é refeito a cada importação.

## Validades
Considera produtos com saldo positivo **vencidos** ou com vencimento em até **14 meses de calendário**, contados a partir de hoje. O cálculo de meses trata viradas de mês e de ano, inclusive fim de mês e ano bissexto.

## Importação (`frontend/js/import/`)
- Cada relatório confirmado **substitui integralmente** o estoque. A gravação é **atômica**: uma única transação do IndexedDB, então uma falha mantém o estoque anterior.
- **Avaliador de Sequência**: usa a aba detalhada “Base de Dados” e ignora as abas de resumo. Só o setor **PULMAO** compõe o pulmão. As linhas de FLOWRACK, SEGREGADO e STAGING e as linhas de catálogo sem endereço e sem saldo são contadas e mostradas na revisão, nunca descartadas em silêncio.
- **PDF “WMS: Lote e Validade dos Produtos”**: PRODUTO vai para código, DESCRIÇÃO para nome, FORNECEDOR para fornecedor, ENDEREÇO para endereço do pulmão, ESTOQUE para quantidade, LOTE para lote e VALIDADE para validade. “ENDEREÇO DE LINHA” e “MOTIVO SEGREGADO” não são usados.
- Linhas com erro aparecem com o número da linha, o motivo e os dados. Só são desconsideradas por **escolha explícita e confirmação**, e ficam registradas no histórico. Cancelar não altera nada. Uma importação sem registros válidos é bloqueada.
- Cabeçalhos repetidos, rodapés e totais são reconhecidos e não contam como erro.

## Sugestões de organização (`frontend/js/domain/suggestions.js`)
- Desde a v9.6.0 só o que envolve **endereço fixo** tem endereço de destino (v9.8.0). A lista mostra o endereço, o produto e a situação: **Endereço fixo** (vazio ou com outro produto), **Altura irregular**, **Palete fechado** e **Controlado**. Um item pode ter mais de uma.
- **Para onde levar** (v9.8.0): fixo vazio recebe o produto dele; produto com endereço fixo próprio, em sequência 1 (ou com o fixo vazio), vai para o fixo dele; produto que ocupa o fixo de outro e não tem fixo vai para o vazio compatível mais próximo, com a Rua 06 só em último caso.
- **Controlado fora da área**: indica somente “Levar para a Rua 03”, sem endereço, a não ser que o produto tenha endereço fixo.
- **Endereço fixo vazio**: mantém a sugestão de onde pegar o produto ou, se não houver, de outro para ocupar o lugar por enquanto.
- **Palete fechado** sem irregularidade não é pendência nem entra nos contadores: aparece só com o filtro Palete fechado ligado.
- Prioridade: palete fechado em altura irregular (máxima); sequência 1 em 05/06; controlado fora da área e fixo vazio; outro produto no fixo; sequência 5+ baixa.

## Dashboard
Além dos indicadores, mostra o gráfico **Endereços do pulmão** (total, ocupados e vazios, nas mesmas cores do mapa), **fixos abastecidos com produto incorreto**, **palete fechado em altura irregular**, **sequência 1 em altura irregular** e o gráfico **Em qual altura está cada sequência**: uma barra por sequência (1 a 5 e 6 ou mais) dividida em alturas baixas (00–02), médias (03–04) e altas (05–06), com a altura mais comum e o total. A tabela detalhada por altura fica em “Ver tabela detalhada por altura”.

## Mapa do pulmão
**Cores padrão** — as mesmas em todos os mapas (mapa do pulmão, vazios, endereços fixos e controlados), escolhidas para não se confundirem (inclusive para daltonismo), e sempre com texto ou ícone:

| Situação | Cor |
|---|---|
| Ocupado (2 ou mais produtos) | azul |
| ▣ Palete fechado (1 produto) | magenta |
| ⚠ Com alerta (outro produto no fixo, sequência irregular, controlado fora da área) | vermelho |
| ★ Endereço fixo vazio | verde (igual ao vazio), com o texto “Fixo vazio” e a borda preta de fixo |
| Vazio | verde, com o texto “vazio” |
| ★ Endereço fixo | borda preta grossa |
| Área de controlados | faixa verde-petróleo à esquerda |

Quando há mais de uma situação, vale: alerta > palete fechado > ocupado > vazio (fixo ou não). Nos mapas com destaque, os demais endereços ficam em cinza.

A rua central é um corredor **cinza médio** com faixa branca, separando os lados ímpar e par. Cada endereço ocupado mostra **quantos produtos** tem e o **total de unidades**; o código aparece ao abrir o endereço. Endereços com alerta têm borda vermelha dupla e cabeçalho vermelho.

Em todos os mapas com destaque (vazios, fixos, controlados, filtros do mapa geral), aparece o **mapa geral** com os endereços desejados em destaque e os demais esmaecidos, e **só as ruas relacionadas** são exibidas.

## Controlados (página)
Mostra **somente produtos controlados**: controlados na área, controlados fora da área e todos os controlados. O mapa destaca os endereços com produto controlado e os vazios da área de controlados; cada endereço mostra só os controlados (quantidade de produtos e unidades).

## Filtros de sequência
O filtro de sequência das tabelas lista cada sequência presente (somente a 1, somente a 2…), “Da 4 para cima (4 ou maior)” e “Todas as sequências”. O mapa do pulmão também tem “4 ou maior”.

## Endereços vazios
A página mostra a quantidade de vazios por altura e uma tabela de vazios por rua × altura, com totais. Ao escolher uma rua, os números passam a ser só daquela rua. A categoria escolhida nos indicadores (controlados, fixos, demais) também filtra esses números.
Altura que não existe na rua (nenhum endereço cadastrado no mapa naquela rua e altura) aparece com **X** na tabela, em vez de 0, e não aparece nos quadros por altura da rua escolhida.

## Sugestões: ignorar e lista por rua
- Cada sugestão pode ser marcada como **⊘ Ignorada** (e desfeita com ↺ Desfazer). A marcação vale só para o relatório atual: ao aplicar um novo relatório, tudo volta a ficar pendente. O número no menu mostra só as pendentes.
- **Lista de sugestões por rua**: imprime as sugestões pendentes (com os filtros da tabela), uma folha por rua, na ordem de percurso (endereço de origem), com quadrado para marcar “feito”, responsável e data.

## Validades
- Faixas (v9.6.0): vencido, até 30, 31 a 60, 61 a 90, **91 dias a 6 meses** e **6 a 14 meses**. Os dias de 6 e 14 meses são calculados pelo calendário a partir de hoje.
Faixas: vencido, até 30 dias, 31–60, 61–90 e mais de 90 dias (clique para filtrar). O mapa tem o filtro “Vencido ou vencendo em até 90 dias”. Aviso **“Lote que vence antes está mais alto”**: mesmo produto, lote que vence antes numa altura maior que outro lote que vence depois (só aviso, nenhuma regra muda).

## Busca rápida
Campo no topo (atalho Ctrl+K): código, produto, lote ou endereço. Endereço completo (ex.: 01.04.02 ou 010402) abre a janela do endereço; o resto abre Produtos já pesquisado.

## Histórico de importações
O painel **O que mudou desde o relatório anterior** compara o relatório atual com o anterior (alertas resolvidos e novos, fixos que ficaram ou deixaram de estar corretos, endereços que esvaziaram ou foram ocupados), usando o cadastro fixo atual nos dois. O Dashboard mostra a **evolução nas últimas importações** (até 10 com cópia guardada): vazios, alertas, fixos com outro produto e fixos vazios.

O painel **Última importação** (data, arquivo, usuário, registros aplicados e linhas desconsideradas) fica no Histórico de importações.

## Impressão
O mapa do pulmão pode ser impresso **uma rua por folha, em A4 deitado**, com a legenda e o filtro atual (“🖨 Imprimir mapa por rua”).
Tabelas são impressas em **A4 retrato**, com as colunas ajustadas ao conteúdo e o nome do produto (coluna **Produto**) com largura mínima, quebrando somente entre palavras. A tela **Produtos** mostra apenas linhas com saldo.
Toda página tem o botão **🖨 Imprimir página**. Ele imprime, ou salva em PDF, os indicadores, mapas e cartões da página e **todas as linhas** de cada tabela com os filtros aplicados, sem paginação. Cada tabela também tem o próprio botão Imprimir, e a janela de um endereço também pode ser impressa.

## Versão mobile e nuvem (`core/auth.js`, `core/cloud.js`, `pages/cloud.js`) — v9.0.0
- Usuário `riosfarma` (minúsculo) com a senha da versão mobile abre o **modo coletor**: só Mapa do pulmão, Endereços vazios, Fora do endereço, Sequência irregular, Lotes em vários endereços, Endereços fixos, Controlados e Nuvem; sem edição, importação, impressão ou exportação. A senha fica só como hash PBKDF2.
- A conta do computador continua igual e é a única que envia dados para a nuvem. O coletor só lê (e a regra do banco recusa gravação de outro e-mail).
- Detalhes e configuração em `docs/NUVEM.md`.

## Cores do mapa e coletor — v9.1.0 (`css/map.css`, `ui/layout.js`)
- Mapa (computador e coletor): ocupado azul claro; palete fechado cinza claro; com alerta laranja claro; vazio verde claro; **fixo vazio** verde claro com borda grossa verde-escura e texto em negrito; **área de controlados (Rua 03)** em vermelho, com textos brancos em negrito (prevalece sobre as outras cores; o alerta continua indicado pelo ⚠).
- Nome de produto controlado: branco em negrito sobre fundo vermelho, em Produtos e na janela do endereço.
- Coletor: menu inclui **Produtos**; campo **📍 Endereço** fixo abaixo do topo em todas as telas (aceita 01.01.01, 010101 ou 01,01,01; Enter abre o endereço); produtos do endereço em cartões (produto, código, estoque, lote, sequência, validade, fornecedor); nenhuma opção de impressão ou CSV.
- v9.1.1: tela Nuvem com campos "Endereço do projeto", "Chave pública", "E-mail (computador|coletor)" e "Senha (computador|coletor)"; sem o aviso sobre senha/chave e sem o guia de configuração na tela (o passo a passo e o SQL ficam em `docs/NUVEM.md`).

## Coletor — v9.2.0 (`domain/lookup.js`, `ui/mobile.js`, `pages/moves.js`)
- **Busca única** no topo: endereço (`01.01.01`, `010101`, `1,1,1`), posição (`01.01`, `0101`), código, nome ou lote. Seis números que formam um endereço do mapa abrem o endereço; senão, valem como código. O botão ABC/123 troca o teclado.
- **Vizinhos**: ◀ ▶ andam na mesma rua, no mesmo lado (ímpar/par) e na mesma altura; ▲ ▼ mudam a altura. Deslizar o dedo na janela faz o mesmo que ◀ ▶.
- **Posição inteira**: todas as alturas, da mais alta para a mais baixa.
- **Sugestões** (coletor): por rua, com os quatro filtros, com "Feito" e "Desfazer". A marca não altera estoque nem mapa; vale até o próximo relatório e vai para a tabela `riosfarma_feitos`. Sem internet, fica guardada e é enviada depois. Desde a v9.9.0 o botão fica só no coletor e o computador **recebe a marca em cerca de 10 segundos**: a sugestão sai de Pendentes e vai para Feitas, e o fixo vazio ganha a etiqueta Feito. O que for marcado sem internet chega em até 2 minutos depois de enviado. O botão também está em Endereços fixos, na lista de fixos vazios. Havendo marcas diferentes para a mesma sugestão, vale a última enviada.
- **Mapa no coletor**: um lado da rua por vez (botões ou deslizar); tocar no número da posição abre a posição inteira.

## Controlados em preto e filtros das movimentações — v9.3.0 (substitui a cor vermelha da v9.1.0)
- Mapa (computador e coletor): endereço da área de controlados **com produto** em preto, textos brancos em negrito; **vazio** em verde claro, igual aos demais (fixo vazio com borda verde-escura). Irregularidade: ⚠ em etiqueta vermelha. O nome do produto controlado continua branco em negrito sobre vermelho.

## Controlados e comparação — v9.4.0
- **Controlados**: nome branco em negrito sobre vermelho em **todas** as telas; no mapa, todo endereço com produto controlado fica preto, inclusive fora da área de controlados (com a etiqueta vermelha ⚠).
- **Comparação de relatórios** (`domain/compare.js`, `pages/compare.js`): percentual de registros com saldo no lugar certo, divergências por tipo e por rua, e o que foi resolvido, surgiu ou continua. Os dois relatórios são avaliados com o cadastro atual. Desde a v9.5.0, **somente no computador**, com gráficos: evolução do percentual nas últimas importações e barras anterior × atual por tipo e por rua.
- Endereços fixos (v9.7.0): o botão **Ocultar mapa / Mostrar mapa** vale para o aparelho e fica lembrado. Tocar num dos cartões do topo, que filtram o mapa, mostra o mapa de novo.
- Janela do endereço (v9.8.0): produto em **sequência 1** que tem endereço fixo em outro lugar mostra o fixo dele e a quantidade do produto lá, ou se está vazio ou ocupado com outro produto. Outras sequências não mostram o aviso.

- Impressão (v9.9.1): todas as letras e números saem em **preto**, em qualquer tema, para impressora em preto e branco. No mapa impresso: ocupado em cinza claro, vazio em branco, alerta com borda tracejada, controlado com borda dupla e fixo vazio com borda grossa.

## Atualização automática pelo WMS (v9.10.0, somente no computador)
- A **Ponte WMS** (pasta `ponte/`) roda no computador da empresa a mesma consulta somente leitura do relatório do Excel (`EXEC` da procedure, mesma conexão ODBC, login do Windows, sem senha). Ela é instalada por usuário, sem administrador, e abre com o Windows. A configuração fica em `%LOCALAPPDATA%\RiosfarmaPonte` e nunca vai para o repositório.
- Ela escuta somente em `127.0.0.1:8765`, responde somente ao site informado na instalação (Origin) e recusa outro nome de servidor (Host). Só aceita leitura, repete a consulta no máximo a cada 5 s e envia apenas as linhas do setor PULMAO (ou sem setor).
- O sistema lê a ponte no intervalo escolhido (10 s, 30 s, 1 min ou 5 min) e valida como na importação manual. As linhas com erro são desconsideradas e contadas.
- Só aplica quando os dados mudam. A **primeira mudança do dia** cria um relatório novo no histórico, e as marcas recomeçam como no relatório diário. As **seguintes** atualizam o relatório do dia: o histórico não cresce e as marcas de Feito e Ignorar continuam valendo.
- A nuvem recebe **no máximo um envio por minuto**; o coletor continua lendo a cada 2 min.
- A tela aberta se redesenha sozinha mantendo a posição e os filtros, exceto quando há digitação, janela aberta, impressão ou a página de importação aberta. Nesses casos, espera.
- Sem a ponte, o topo mostra **⟳ WMS sem conexão**, os dados ficam como estão e o sistema tenta de novo a cada 30 s. A importação manual continua disponível, mas, com a automática ligada, a próxima leitura do WMS a substitui se os dados forem diferentes.

- **Pasta da Ponte pelo sistema (v9.13.0)**: o botão monta no navegador um ZIP com os arquivos de `ponte/` e um `site.txt` com o endereço do site. Só funciona pelo site (https), não pelo HTML aberto do computador. O navegador não instala nem extrai: isso é feito pelo usuário. Depois do download, a página procura a Ponte a cada 5 s, por até 30 min, e se vincula. O instalador aceita o relatório aberto no Excel e usa a conexão de 64 ou de 32 bits, a que funcionar.
- `frontend/js/core/ponte-arquivos.js` é gerado por `node scripts/build.js`; edite sempre `ponte/`.

### Arquivo do Excel (v9.12.0, modo padrão)
- O usuário escolhe uma vez o relatório que atualiza no Excel. O sistema verifica o arquivo no intervalo escolhido e só o lê de novo quando ele foi **salvo**. Só leitura: o arquivo nunca é alterado.
- Os dados são tão recentes quanto o último **Atualizar tudo + salvar** no Excel; o painel e o topo mostram a hora em que o arquivo foi salvo.
- A validação, o relatório por dia e as marcas seguem as mesmas regras acima.
- A permissão fica só neste navegador, fora do backup e da nuvem. Se o navegador pedir de novo, o topo mostra **⟳ WMS clique para permitir**.
- Arquivo em uso, movido ou com colunas faltando: aviso na tela e estoque preservado.
- Requer Chrome ou Edge no computador. A Ponte continua como segunda opção.

## Mapa 3D das longarinas (v9.11.0, `frontend/js/ui/map3d.js`)
- Todos os mapas (Mapa do pulmão, Vazios, Endereços fixos e Controlados), no computador e no coletor, abrem em **3D**. O botão **Plano** volta ao mapa anterior; a escolha fica lembrada no aparelho. Sem WebGL 2, aparece só o plano.
- **Nenhuma regra muda**: situação, cores, textos, filtros e destaque vêm da mesma análise do mapa plano.
- Colunas a cada duas posições. As posições que só existem da altura 04 para cima aparecem como passagem livre embaixo. As ruas 01, 05 e 06 começam na altura 01, desenhada junto ao piso.
- Palete fechado: um volume único. Dois ou mais produtos: caixas empilhadas. Vazio: vão livre com moldura verde (grossa no fixo vazio). ★ endereço fixo e ⚠ alerta. O tamanho da carga é ilustrativo e não representa a quantidade.
- As medidas e a distância entre as ruas são ilustrativas.
- Quando os dados se atualizam sozinhos, a vista e a posição da câmera são mantidas. A **impressão** usa sempre o mapa plano.

## Galpões, flowrack, fixo errado e comparação por horário (v9.14.0)
- **Galpões** (`domain/physical.js`): Galpão 01 = Ruas 01, 02 e lado ímpar da Rua 03. Galpão 02 = lado par da Rua 03 e Ruas 04, 05 e 06. Separa mapas, vazios, ocupação e comparação, e é filtro nas tabelas. Não muda as regras de sugestão nem de distância.
- **Flowrack** (`domain/flowrack.js`): cada endereço tem um único produto. O primeiro produto visto no endereço fica registrado como o dele (`flowrackDono`). Se já houver mais de um na primeira leitura, vale o do cadastro fixo (coluna END) ou o de maior quantidade. Outro produto com saldo no endereço gera alerta de **prioridade máxima** até sair. A troca só é aceita no computador, com confirmação.
- **Controlados do flowrack**: os produtos dos endereços que começam com **05** entram na lista de controlados. Um produto colocado errado no 05 não entra.
- **Produto no fixo errado**: se o produto está no fixo de outro e tem fixo próprio, o sistema mostra o fixo correto, em qualquer sequência.
- **Pegar palete fechado** (Endereços fixos): fixos vazios cuja origem sugerida é um palete fechado.
- **Comparação**: cada importação é um horário. Na atualização automática, guarda no máximo um horário a cada 30 minutos; ficam os 24 mais recentes e o último de cada dia. Mudanças no estoque são conferidas por código e lote.
- **Menu**: Dashboard é sempre o primeiro. A ordem final é fixa: Relatórios, Validades, Comparação de relatórios, Importar relatórios, Histórico de importações e Backup/dados. Páginas novas entram acima.
- **Coletor**: só Mapa, Produtos, Endereços vazios, Fora do endereço, Sequência irregular, Lotes, Endereços fixos e Controlados (e Nuvem, para a conexão). Barra de baixo: Mapa, Vazios e Fixos. A tela Sugestões saiu; mapa só plano.

## Serviço do portal e Doca (v9.15.0)
- **Fontes do WMS**: arquivo do Excel (padrão), Ponte WMS e o serviço local do Portal da Logística (`127.0.0.1:4180/estoque`, somente leitura). As três passam pela mesma validação. O serviço do portal é consultado no máximo uma vez por minuto na verificação automática.
- O serviço não faz parte deste projeto e pode recusar outros sites. O pedido feito pelo celular, que o portal tem, não existe aqui: o coletor recebe o que o computador envia para a nuvem.
- **Ponte 1.1.0**: além do pulmão, entrega o flowrack e a doca (setor DOCA ou STAGING com endereço que começa com DC).
- **Doca** (`domain/doca.js`): a sequência provável junta os lotes do pulmão e da doca, por validade; no empate, pelo nome do lote. Destino: mesmo lote em altura permitida; depois vazio, com preferência para o fixo do produto. Sequência 1 vai para as alturas de baixo; as demais, para o vazio mais alto permitido. Cada vazio é sugerido uma vez.
- Uma fonte que só traz o pulmão não apaga a última doca nem o último flowrack lidos.
