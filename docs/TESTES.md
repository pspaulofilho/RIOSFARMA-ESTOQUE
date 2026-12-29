# Testes e verificações

Execução de 10/12/2026, v8.9.1. Todos os testes usaram **bancos isolados**: IndexedDB simulado no Node e origens `localhost` próprias no navegador de testes. O banco real do usuário não foi tocado.

## 1. Testes automatizados (`npm test`): 41/41 aprovados

| Nº do requisito | Teste | Resultado |
|---|---|---|
| 2 | Migração do sistema anterior: senhas preservadas (login com a senha antiga), perfis viram Empilhador, Rios vira RiosFarma, fixo e detalhes, histórico e grupo CONTROLADOS migrados, banco antigo intacto, migração não repete | ✔ |
| 3 | Somente dois temas; preferências antigas (light, accessible, dark) convertidas | ✔ |
| 5 | Rua 07 fora de consultas, mapas, ocupação e vazios, com o registro preservado | ✔ |
| 6 | Todas as posições especiais têm só as alturas 04–06; 01.50.00 não é vaga; saldo fora do mapa é guardado e não conta como ocupação | ✔ |
| — | Mapa do pulmão pelo início e fim de cada rua (ímpar/par, altura inicial 00 ou 01); todos os 1.672 endereços participam | ✔ |
| 7 | Área de controlados (Rua 03, ímpar e par, 02–06) e exceções 49/51/22/24; classificação não deduzida da localização | ✔ |
| 8 | Endereço com saldo positivo nunca é vazio, mesmo com uma linha de saldo zero | ✔ |
| 9 | Soma das categorias = total; endereços distintos; sem vazios antes da 1ª importação | ✔ |
| 10 | Sequência 3 não gera irregularidade | ✔ |
| 11 | Alerta só para seq. 5 em 00–03 e seq. 6+ em 00–04; seq. 4 nunca alerta; sem saldo e controlado não geram | ✔ |
| — | Alturas permitidas por sequência (geral e controlados) | ✔ |
| 12 | Sequência preservada conforme a planilha; ausente, zero ou fracionária é erro e não vira 1; lote com zeros à esquerda; data dd/mm/aa | ✔ |
| 14 | Mapa de fixos só com fixos fisicamente válidos | ✔ |
| 15, 19 | Substituição completa do estoque; cadastro fixo preservado; ausência torna o endereço vazio | ✔ |
| 16 | Mapeamento COD, DESCRIÇÃO, END (flowrack) e END FIXO (pulmão) | ✔ |
| 17 | Produto incorreto no fixo: esperado somente em sequência 1, quantidades somadas, nada inventado | ✔ |
| 18 | Mesmo lote em vários endereços: código, lote, validade e sequência; aviso de endereço fixo | ✔ |
| — | Fixo vazio: produto correto em sequência 1 (prefere 05/06), senão a menor sequência; sem o produto, outro produto em seq. 1 de 05/06 (temporário), sempre com lote; sugestões; sequência 1 em altura irregular; tabela sequência × altura | ✔ |
| — | Cadastro fixo com várias abas (CODIGO, END.FLOWRACK, ENDEREÇO.FIXO), título de seção ignorado, aba CONTROLADO | ✔ |
| 20 | Linhas desconsideradas registradas no histórico | ✔ |
| 21 | Importação sem registros é bloqueada sem alterar dados | ✔ |
| 22 | Backup completo, restauração e recusa de backup inválido | ✔ |
| 23 | Tabela: filtro lista cada sequência disponível; ordenação e filtro sobre o conjunto completo antes da paginação; datas cronológicas; opção Todos; ações corretas após ordenar; CSV protegido contra fórmulas | ✔ |
| 25 | HTML independente contém todos os scripts da fonte, na mesma ordem e com conteúdo idêntico; bibliotecas embutidas; sem dependências externas | ✔ |
| — | Aplicação atômica: falha no meio da transação mantém o estoque anterior | ✔ |
| — | Restauração do histórico preserva o cadastro fixo | ✔ |
| — | Troca de senha exige a senha atual | ✔ |
| — | Validade: 14 meses de calendário com fim de mês e ano bissexto | ✔ |
| — | CSV: separador, aspas, zeros à esquerda; “ENDEREÇO DE LINHA” ignorado; cabeçalho repetido e rodapé reconhecidos; sem sequência sinalizado | ✔ |
| — | JSON validado; backup recusado como relatório | ✔ |
| — | Avaliador: só PULMAO; outros setores e catálogo contados | ✔ |
| — | **Relatórios reais** (opcional, arquivos não distribuídos) | ✔ |

### Conferência com os relatórios reais
“Avaliador de Sequêcia – Pulmão – 240.xlsx” e “ENDEREÇO FIXO PULMAO..xlsx”:
- Linhas lidas da aba **Base de Dados**: **4.566** registros PULMAO válidos e **0** erros. As sequências importadas são idênticas às da planilha.
- Todos os endereços do relatório estão dentro do mapa do pulmão; 40 registros da Rua 07 ficam guardados, mas fora das consultas.
- Cadastro fixo: **278** vínculos (abas CONTROLADO 48, RUA 1 100, RUA 2 48, RUA 3 82; a aba “1,2,3” repete 230 vínculos, que entram uma vez), **0** erros, 1 linha de título ignorada, Planilha1–3 ignoradas, **48** códigos controlados.
- Mapa: **1.672** endereços, **1.166** ocupados e **506** vazios (45 de controlados + 42 fixos + 419 demais = 506).
- Fixos: 161 corretos, **47 vazios** (37 com local em sequência 1 para pegar o produto) e 70 com outro produto.
- Alerta de sequência: **94** (com os 48 controlados cadastrados; 121 sem eles). Lotes em vários endereços: **812**. Alertas de validade: **425**.
- Controlados fora da área: **31** (área de controlados: Rua 03, alturas 02–06, incluindo os “NOVOS ENDEREÇOS” da altura 02).

### v9.1.0 — cores do mapa e coletor
- Navegador de testes com o relatório real: Rua 03 (área de controlados) toda em vermelho com texto branco; Rua 01 com azul claro, cinza claro, laranja claro, verde claro e fixo vazio com borda grossa.
- Coletor (360×640): menu com Produtos; campo de endereço "03,01,02" abre 03.01.02 com 2 cartões e nome controlado em vermelho; sem botões de imprimir/CSV.
- Produtos (computador): nome de controlado branco sobre vermelho.

### v9.0.0 — versão mobile e nuvem
- 26: login `riosfarma` + senha mobile abre o modo coletor; senha errada é recusada; a senha não aparece no código.
- 27: Supabase **simulado** (servidor local de teste): computador envia, coletor baixa e guarda, não baixa de novo sem novidade, coletor não envia, gravação de outro e-mail é recusada, contas/senhas não vão para a nuvem.
- Navegador de testes em 480×800: menu com só as 7 telas + Nuvem (gaveta ☰), cadastro fixo/controlados sem edição, sem imprimir/CSV, janela do endereço sem “Ver na lista” e sem imprimir.
- **Não verificado**: conexão com um projeto Supabase real e o coletor físico.

## 2. Verificações de interface (navegador de testes, Chromium do app, origem localhost isolada)

| Nº do requisito | Verificação | Resultado |
|---|---|---|
| 1 | Login abre com Usuário e Senha vazios e o foco em Usuário, inclusive depois de Sair | ✔ |
| 3 | Configurações oferece só “Claro vivo” e “Escuro”; tema escuro aplicado | ✔ |
| — | Importação do cadastro fixo de várias abas pela tela; mapa dos fixos; janela do fixo vazio indica onde pegar (ex.: 01.01.02 ← 05.01.05) | ✔ |
| — | Relatórios reais (v8.2): 47 fixos vazios, todos com origem (37 com o produto correto em seq. 1, 10 com produto temporário em seq. 1 de 05/06); 70 fixos com produto incorreto; 88 registros de sequência 1 em 05/06; gráfico sequência × altura no Dashboard | ✔ |
| — | Janela de endereço aberta pela origem/destino em Alertas fecha com um clique, mesmo depois de visitar a página várias vezes | ✔ |
| — | Mapa do pulmão: rua central destacada; células com nº de produtos e total de unidades (1366 px) | ✔ |
| — | v8.3: gráfico simplificado por faixa de altura; mapa de fixos só com as Ruas 01–03 (que têm fixo); rua cinza médio; alertas com borda dupla; controlados somente com produtos controlados; fixo vazio com “Pegar em” completo e outros locais em seq. 1 (ou só seq. 2) | ✔ |
| 18d | v8.4: palete fechado (um produto no endereço); prioridade máxima em altura irregular; temporário prefere palete fechado; seq. 1 em 05/06 como alerta. Relatórios reais: 559 paletes fechados, 53 em altura irregular, 10/10 temporários com palete fechado | ✔ |
| — | v8.4.1: banco local existente sem todas as tabelas (criado por outra versão) → cria só as que faltam, sem apagar dados; banco com o mesmo nome em formato de outro sistema → usa um banco próprio (`riosfarma-gestao-v8`) e não altera o outro | ✔ |
| — | v8.5.0: cores padrão iguais em todos os mapas (pulmão, vazios, fixos, controlados); paleta validada para daltonismo e visão normal | ✔ |
| — | v8.6.0: vazio em verde em todos os mapas; Flowrack fora das telas (dado preservado); Última importação no Histórico; gráfico de endereços (total/ocupados/vazios) no Dashboard; filtro de sequência “4 ou maior”; Relatórios entre Controlados e Validades | ✔ |
| — | v8.7.0: nome do produto legível nas tabelas (coluna “Produto” com largura própria, sem quebra letra a letra); impressão em A4 retrato com colunas ajustadas ao conteúdo; “Descrição” renomeada para “Produto”; Produtos sem a opção “Incluir linhas com saldo zero” | ✔ |
| — | v8.8.0: fixo vazio na mesma cor verde do vazio, com o texto “Fixo vazio”; vazios por rua e por altura (e por altura da rua escolhida) na página Endereços vazios | ✔ |
| — | v8.8.1: altura inexistente na rua marcada com ✕ vermelho nos vazios por altura; frase da Rua 07 removida do gráfico do Dashboard | ✔ |
| — | v8.8.2: altura inexistente com X simples na tabela (sem fundo vermelho) e omitida dos quadros por altura da rua | ✔ |
| 18e | v8.9.0: vazios mais próximos (alturas permitidas, fixo de outro produto excluído) e chave estável de sugestão | ✔ |
| — | v8.9.0: marcar sugestão feita/ignorada; lista de movimentações por rua; O que mudou; evolução no Dashboard; faixas de validade e aviso de lote; busca rápida; mapa por rua em A4 deitado — conferidos no navegador isolado | ✔ |
| — | v8.9.1: sugestões mostram somente o botão ⊘ Ignorar (e ↺ Desfazer) | ✔ |
| — | Mapa dos vazios mostra só os 506 vazios; “Imprimir página” inclui o mapa e as 506 linhas da tabela, sem paginação nem controles | ✔ |
| — | As 16 páginas têm “Imprimir página”, sem erros no console e sem os textos removidos (altura inexistente, bloqueado, sem informação, capacidade) | ✔ |
| 4 | Menu rolado até o fim (208 px); clique real em “Relatórios” mantém a rolagem em 208 px | ✔ |
| 13 | Clique em 01.01.01 com o filtro “Vazios” ativo (endereço esmaecido) abre o conteúdo exato; “Ver na lista de produtos” mostra só o endereço, com o botão “Mostrar todos” | ✔ |
| 20, 21 | CSV com erro: “Aplicar” sem a escolha explícita é recusado (estoque inalterado, 4.566); Cancelar não altera nada | ✔ |
| 24 | As 16 páginas abertas em 1440 px de largura sem rolagem horizontal (`scrollWidth = clientWidth`); abaixo de 1100 px as tabelas viram cartões | ✔ |
| 25 | HTML independente na mesma origem: mesmos indicadores do modular (2.063.808 un., 1.166 ocupados, 595 vazios…); importação de XLSX e PDF com as bibliotecas embutidas; sem erros no console | ✔ |
| — | Importação real pela interface: revisão completa em cerca de 5,5 s (arquivo de 3,3 MB e 23.943 linhas), com progresso | ✔ |
| — | PDF sintético no estilo WMS: colunas corretas, “ENDEREÇO DE LINHA” ignorado, linha inválida listada com o motivo, sinalização “sem sequência” | ✔ |
| — | Imagem: abre a transcrição manual com a imagem ao lado | ✔ |
| — | Mapa: alturas 00–03 das posições 50/52 hachuradas; área de controlados com 22/24 e 49/51 a partir de 04 | ✔ |

## 3. Pendências e o que não foi possível verificar aqui
- **Abrir o HTML direto do disco (`file://`) no Chrome ou Edge do usuário.** O navegador de testes não abre arquivos locais desse tamanho. O código usa só scripts clássicos e IndexedDB, que funcionam em `file://` no Chrome e no Edge. Ainda assim, recomenda-se abrir uma vez e conferir o login e uma importação.
- **Migração com o banco real do sistema anterior**: testada com um banco antigo simulado (mesmo formato do v7.0), não com o banco real do usuário, de propósito, para não alterá-lo. Na primeira abertura no navegador onde o v7.0 era usado, confira as contas e o estoque. Faça antes um backup pelo sistema anterior, se possível.
- **PDF real “WMS: Lote e Validade dos Produtos”**: testado com um PDF sintético do mesmo layout. Nenhum PDF real foi fornecido.
- Arquivos XLS, XLSB e ODS: suportados pelo SheetJS, mas não testados com arquivos reais.

## v9.2.0 (16/12/2026): coletor com busca única, navegação, movimentações e toque
- Automatizados: 42/42 sem relatórios reais e 43/43 com eles. Novo teste 28 (busca, vizinhos e posição inteira); o teste 27 passou a cobrir o "Feito" com Supabase simulado: tabela ausente, envio da marca guardada, recebimento no computador, desfazer e relatório novo.
- Navegador isolado, 360x640: busca por endereço, posição, código e nome; anterior e próximo por botão e por deslize simulado; botão Voltar fecha a janela; Feito e Desfazer sem alterar o estoque; nenhuma página mais larga que a tela.
- Computador: mapa com os dois lados e marca "Feitas" em Alertas e sugestões.
- Não verificado: aparelho coletor físico e a tabela `riosfarma_feitos` no Supabase real.

## v9.3.0 e v9.4.0 (16/12/2026)
- Novos testes: 29 (filtros das movimentações), 30 (destino mais próximo e Rua 06 em último caso) e 31 (comparação de relatórios).
- Com o relatório real, 94 sugestões ainda vão para a Rua 06: são todas de sequência 1 (alturas 00 a 04) e os 79 vazios compatíveis das Ruas 01 a 05 já estão todos usados.

## v9.6.0 (16/12/2026)
- Sugestões sem endereço de destino (testes 18b, 18d, 18e e 29) e novas faixas de validade (teste 30). O teste antigo de destino mais próximo e Rua 06 foi retirado junto com a função.

## v9.7.0
- Testes 18b (sugestão do fixo vazio) e 27 (marca de feito só no coletor) ampliados; mapa dos fixos ocultar/mostrar e Feito conferidos no navegador isolado.

## v9.8.0 (17/12/2026)
- Novo teste 29b (maior quantidade, 2ª opção, fixo do produto, Rua 06 por último); 18b e 29 atualizados. Aviso de endereço fixo conferido na janela do endereço, no computador e no coletor.

## v9.9.0
- Teste 27: o computador recebe a marca de Feito pela consulta leve. No navegador isolado, com a nuvem simulada: aviso, lista Feitas, contador e etiqueta no fixo vazio atualizados sem recarregar a página.

## v9.9.1
- Coletor a 360×640, endereço com muitos produtos: a janela fica do tamanho da tela, o conteúdo rola até o último produto e o rodapé continua visível. Estilos de impressão conferidos: nenhum texto fora do preto, nos dois temas.

## v9.10.0
- Teste 32 (ponte simulada): validação igual à manual, só aplica quando muda, um relatório por dia, marcas mantidas, histórico sem crescer, resposta sem colunas obrigatórias recusada.
- Ponte real com ODBC (driver do Excel e planilha fictícia; o WMS não existe nesta máquina): 210 linhas lidas, 160 do pulmão. Também conferidos: recusa de site estranho (403), de Host trocado (403) e de escrita, preflight de rede local (204), leituras repetidas em menos de 5 s respondidas sem nova consulta e porta inacessível fora do 127.0.0.1.
- No navegador: testar conexão, ligar a automática, mudança na base aparecendo na tela em 2 s com o filtro mantido, ponte parada mostrando "sem conexão" sem perder dados.
- Instalador: conexão e consulta lidas do relatório real (sem senha gravada). Instalação completa não executada nesta máquina.

## v9.11.0
- Teste 33: as passagens (posições só da altura 04 para cima) formam vãos completos de duas posições, como o 3D desenha, e o mapa 3D está ligado à página.
- Navegador, com dados fictícios: 72 cliques em endereços das seis ruas, nos dois lados, abriram o endereço certo; arrastar não abre; pinça e toque no coletor; filtros; tema escuro; tela cheia; câmera mantida na atualização automática; impressão com o mapa plano.

## v9.12.0
- Teste 34 (arquivo acompanhado): lê só quando o arquivo é salvo, um relatório por dia, permissão perdida e devolvida, arquivo em uso, movido ou errado sem alterar o estoque.
- Navegador, com o relatório real: 4.566 registros do pulmão lidos em 1,7 s; arquivo regravado aplicado sozinho; continua após recarregar a página; permissão pelo topo; backup sem a permissão do arquivo.
- Não testado: a janela de escolha do Chrome (simulada) e o salvamento pelo Excel ligado ao WMS.

## v9.13.0
- Teste 35: ZIP da Ponte íntegro (CRC), igual à pasta `ponte/`, com o endereço do site; recusado no arquivo local.
- Ciclo completo em pasta isolada, com conexão ODBC fictícia: ZIP extraído pelo Windows, instalador com o relatório aberto por outro programa, Ponte iniciada e página vinculada sozinha (160 registros). Com o relatório real, sem WMS nesta máquina, o instalador explica a falha e não instala.
- Não testado: a conexão real com o WMS, a conexão de 32 bits e a janela "Salvar" do Chrome (simulada).

## v9.14.0
- Testes 36 a 40: galpões, flowrack (dono, alerta, controlados do 05), fixo errado, mudanças entre horários e ordem do menu. O teste 32 passou a conferir os horários guardados no dia.
- Navegador, com o relatório real num servidor local de teste: 2.494 endereços do flowrack, 217 do 05; todas as telas do computador e do coletor sem erro.
- Não testado: o WMS real.

## v9.15.0
- Testes 41 e 42: serviço do portal (simulado) e Doca. Ponte 1.1.0 testada com banco simulado. Navegador: conexão e aba Doca no computador e no coletor.
- Não testado: o serviço e o WMS reais.
