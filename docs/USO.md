# Guia de uso

## Login
- Usuário e senha começam vazios, e o cursor fica no campo Usuário, inclusive depois de sair.
- “👁 Mostrar” exibe ou oculta a senha. **Sair** fica no canto superior direito.
- Existe um único perfil, **Empilhador**, com acesso completo.
- É um login **local**: protege contra acesso casual neste navegador, mas não é autenticação de servidor.

## Menu
| Página | Para que serve |
|---|---|
| Dashboard | Indicadores do último relatório. Cada cartão abre a consulta correspondente. |
| Alertas e sugestões | Resumo das irregularidades e sugestões de organização, inclusive onde pegar o produto para abastecer um fixo vazio. |
| Produtos | Todos os registros, com pesquisa e filtros. Abre filtrada por endereço quando você vem do mapa. |
| Mapa do pulmão | Rua central, posições ímpares à esquerda e pares à direita. Filtros: rua, ocupados, vazios, vazios de controlados, outros vazios, fixos vazios, irregulares e sequência. Também destaca um produto. |
| Endereços vazios | Total e categorias (controlados, demais, fixos), com conferência da soma e um mapa só com os endereços vazios. |
| Fora do endereço | Produto incorreto no fixo e controlado fora da área. |
| Sequência irregular | Sequência 5 ou maior na altura 04 ou abaixo, fora da altura permitida. Mostra a tabela de alturas por sequência. |
| Lotes em vários endereços | Mesmo produto, lote, validade e sequência em mais de um endereço, com aviso quando o produto tem endereço fixo. |
| Endereços fixos | Mapa do pulmão só com os fixos; fixos vazios com o local de onde pegar o produto em sequência 1; produto incorreto; cadastro (importar, adicionar, editar, remover). |
| Controlados | Mapa da área, produtos na área, controlados fora da área, todos os produtos e cadastro de produtos controlados. |
| Validades | Vencidos e a vencer em até 14 meses. |
| Importar relatórios | Estoque e cadastro fixo, sempre com revisão antes de aplicar. |
| Histórico de importações | Data, arquivo, usuário e quantidade. Permite ver as linhas desconsideradas e restaurar um estoque anterior. |
| Comparação de relatórios | Mostra se o estoque melhorou ou piorou entre dois relatórios: percentual no lugar certo, divergências por tipo e por rua, resolvidas e novas, com gráficos. Só no computador. |
| Relatórios | Exportação em CSV e impressão/PDF de cada consulta, com os filtros aplicados. |
| Configurações | Tema (Claro vivo ou Escuro), backup completo, restauração e informações do armazenamento. |
| Minha conta | Trocar a própria senha e sair. |

## Clique em um endereço
Em qualquer mapa ou tabela, clicar em um endereço abre **exatamente o conteúdo daquele endereço**, independentemente dos filtros: produtos, lotes, validades, sequências, quantidades, vínculo fixo e irregularidades. Na janela, “Ver na lista de produtos” abre a lista filtrada por esse endereço, com o botão “✕ Mostrar todos os produtos”. O botão “🖨 Imprimir” imprime o conteúdo do endereço.

## Tabelas
- Pesquisa por produto, código, lote, endereço ou fornecedor (todas as palavras precisam aparecer).
- Filtros por rua, por sequência (incluindo “4 ou maior” e “sem sequência”) e por coluna. Em colunas numéricas, aceita `>10`, `<5` e `=0`.
- Clique no título da coluna para ordenar em ordem crescente e, de novo, para decrescente. Datas são ordenadas cronologicamente e quantidades numericamente.
- **Colunas** escolhe as colunas visíveis. **Mostrar tudo** limpa os filtros.
- Linhas por página: 25, 50, 100, 250, 500 ou **Todos**. Filtros e ordenação valem para o conjunto completo, antes da paginação.
- **⬇ CSV** exporta os registros filtrados (separador “;”, compatível com Excel e protegido contra fórmulas). **🖨 Imprimir** permite imprimir ou salvar em PDF. Os dois identificam o relatório, os filtros e a data.

## Importar o relatório de estoque
1. Arraste o arquivo ou clique para escolher. Formatos: XLSX, XLS, XLSM, XLSB, ODS, XML, CSV, TSV, TXT, JSON, PDF e imagens.
2. O sistema reconhece o modelo e as colunas. Se algo estiver errado, ajuste em **Mapeamento de colunas** e clique em “Reprocessar”.
3. Revise:
   - registros válidos, linhas com erro (linha, motivo e dados), novos, ausentes e quantidades alteradas;
   - linhas ignoradas, com o motivo: outros setores, catálogo sem saldo, cabeçalhos, rodapés e Rua 07;
   - avisos: registros com endereço fora do mapa do pulmão.
4. Se houver erros, escolha **“Desconsiderar as N linhas com erro e aplicar somente os válidos”** ou cancele.
5. Clique em **Aplicar relatório** e confirme. O estoque anterior é substituído por inteiro e continua restaurável pelo Histórico.

### PDF e imagens
- **PDF com texto** (ex.: WMS Lote e Validade): os dados são extraídos e passam pela revisão. Confira os “valores duvidosos” listados.
- **PDF digitalizado ou imagem**: abre uma **grade de transcrição manual** ao lado das páginas. Dá para colar dados tabulados de outra ferramenta.
- Sem coluna de sequência, a revisão pede para complementar a sequência na grade ou confirmar a aplicação sem ela.

## Backup e transferência
*Configurações → Baixar backup completo* gera um arquivo JSON com tudo, inclusive o histórico e os hashes das senhas. Em outro computador ou navegador, use *Restaurar backup*. O arquivo é validado, um resumo aparece antes, e a restauração substitui todos os dados daquele navegador. Backups do sistema anterior também são aceitos.

## Imprimir
Toda página tem o botão **🖨 Imprimir página**, no canto superior direito. Ele imprime, ou salva em PDF, o que a página mostra: indicadores, mapas, cartões e **todas as linhas** das tabelas com os filtros aplicados, sem paginação. Cada tabela tem também o botão **🖨 Imprimir**, só para ela. A janela de um endereço também tem o botão Imprimir.

## Cadastro fixo com várias abas
O arquivo “ENDEREÇO FIXO PULMAO” tem as abas CONTROLADO, RUA 1, RUA 2, RUA 3 e “1,2,3”. Todas são lidas juntas: vínculos repetidos entram uma vez e as abas Planilha1–3, que não têm ENDEREÇO.FIXO, são ignoradas. A revisão oferece, já marcado, cadastrar os códigos da aba CONTROLADO como produtos controlados.

## Cores do mapa
| Cor | Significado |
|---|---|
| Azul claro | Ocupado, com dois ou mais produtos |
| Cinza claro | Palete fechado, com um só produto |
| Laranja claro com ⚠ | Com alguma irregularidade |
| Verde claro | Vazio |
| Verde claro com borda grossa | Endereço fixo vazio |
| Borda escura com ★ | Endereço fixo |
| Preto com texto branco | Endereço da área de controlados, ou com produto controlado; a etiqueta vermelha ⚠ indica irregularidade |

O nome de produto controlado aparece em branco e negrito sobre fundo vermelho.

## Coletor (versão mobile)
O coletor tem usuário e senha próprios e mostra só as telas de consulta. Os dados chegam do computador pela nuvem.

- **Busca no topo**: aceita endereço, código, nome do produto ou lote. O botão **ABC/123** troca o teclado.
- **Posição inteira**: digite, por exemplo, `01.01` para ver todas as alturas, de cima para baixo.
- **◀ ▶ ▲ ▼** na janela do endereço: passam para a posição ou a altura vizinha. Deslizar o dedo para os lados também funciona.
- **Mapa**: mostra um lado da rua por vez.
- **Sugestões**: endereços que precisam de atenção, por rua; endereço fixo mostra de onde pegar e para onde levar, com filtros (Endereço fixo, Altura irregular, Palete fechado e Controlado) e o botão **✔ Feito**. Marcar como feito não altera o estoque nem o mapa, que só mudam com o próximo relatório.

A página **Nuvem** guarda os dados de conexão do computador e do coletor.

## Atualização automática com o arquivo do Excel (computador, sem instalar nada)
1. Use o computador em que o Excel atualiza com o WMS e abra o sistema no Chrome ou no Edge.
2. Em **Importar relatórios**, deixe marcado **Arquivo do Excel** e clique em **Escolher arquivo do Excel**. Selecione o relatório do pulmão e permita a leitura.
3. No Excel: **Dados → Atualizar tudo**, espere terminar e **salve (Ctrl+S)**. O sistema atualiza sozinho na verificação seguinte.
4. Se o topo mostrar **⟳ WMS clique para permitir**, clique ali e permita.

## Atualização automática pela Ponte WMS (computador, opcional)
1. No computador da empresa (o mesmo em que o Excel atualiza), abra o **site** e vá em **Importar relatórios → Ponte WMS → 📁 Baixar pasta para a Área de Trabalho**.
2. Clique com o botão direito no ZIP, escolha **Extrair tudo** e, na pasta extraída, dê dois cliques em **Instalar ponte**.
3. Escolha o arquivo do relatório do pulmão. O endereço do site já vai preenchido.
4. Com a página aberta, o sistema se vincula sozinho; se não, clique em **🔗 Vincular ao sistema**. Se o navegador pedir acesso à rede local, permita. Escolha o intervalo. O topo mostra **⟳ WMS** com o horário da última leitura.
Deixe o sistema aberto numa aba. Minimizado, o navegador pode espaçar as leituras para cerca de uma por minuto. Para remover: **Desinstalar ponte.cmd**.

## Mapa em 3D
- **Visão geral**, **Dentro da rua**, **Lado ímpar** e **Lado par** mudam a vista. Com várias ruas, os botões **Rua 01 a 06** levam até cada uma.
- **Computador**: clique no endereço para abrir. Arraste para girar (nos lados ímpar e par, para andar); o botão direito faz o contrário. A roda do mouse aproxima depois de clicar no mapa. Teclado: setas, `+`, `−` e Home.
- **Coletor**: toque para abrir, arraste para andar, dois dedos para aproximar. Tocar na placa com o número da posição abre a posição inteira.
- **‹ ›** andam pela longarina, **⟲** volta ao início e **⛶** abre em tela cheia (Esc sai).
- **Plano** mostra o mapa anterior, em quadrados.
