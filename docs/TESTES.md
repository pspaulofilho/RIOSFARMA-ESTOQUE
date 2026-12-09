# Testes e verificações

Execução de 08/12/2026, v8.0.0. Todos os testes usaram **bancos isolados**: IndexedDB simulado no Node e origens `localhost` próprias no navegador de testes. O banco real do usuário não foi tocado.

## 1. Testes automatizados (`npm test`): 32/32 aprovados

| Nº do requisito | Teste | Resultado |
|---|---|---|
| 2 | Migração do sistema anterior: senhas preservadas (login com a senha antiga), perfis viram Empilhador, Rios vira RiosFarma, fixo e detalhes, bloqueios, histórico e grupo CONTROLADOS migrados, banco antigo intacto, migração não repete | ✔ |
| 3 | Somente dois temas; preferências antigas (light, accessible, dark) convertidas | ✔ |
| 5 | Rua 07 fora de consultas, mapas, ocupação e vazios, com o registro preservado | ✔ |
| 6 | Todas as posições especiais têm só as alturas 04–06; 01.50.00 não é vaga; saldo em altura inexistente vira divergência | ✔ |
| 7 | Área de controlados (Rua 03, ímpar e par, 03–06) e exceções 49/51/22/24; classificação não deduzida da localização | ✔ |
| 8 | Endereço com saldo positivo nunca é vazio, mesmo com uma linha de saldo zero | ✔ |
| 9 | Soma das categorias = total; endereços distintos; sem vazios antes da 1ª importação | ✔ |
| 10 | Sequência 3 não gera irregularidade | ✔ |
| 11 | Sequência 4+ irregular em 00–04 e regular em 05–06; sem saldo não gera | ✔ |
| 12 | Sequência preservada conforme a planilha; ausente, zero ou fracionária é erro e não vira 1; lote com zeros à esquerda; data dd/mm/aa | ✔ |
| 14 | Mapa de fixos só com fixos fisicamente válidos | ✔ |
| 15, 19 | Substituição completa do estoque; cadastro fixo preservado; ausência torna o endereço conhecido vazio | ✔ |
| 16 | Mapeamento COD, DESCRIÇÃO, END (flowrack) e END FIXO (pulmão) | ✔ |
| 17 | Produto incorreto no fixo: esperado somente em sequência 1, quantidades somadas, nada inventado | ✔ |
| 18 | Agrupamento produto/lote/validade por endereço distinto | ✔ |
| 20 | Linhas desconsideradas registradas no histórico | ✔ |
| 21 | Importação sem registros é bloqueada sem alterar dados | ✔ |
| 22 | Backup completo, restauração e recusa de backup inválido | ✔ |
| 23 | Tabela: ordenação e filtro sobre o conjunto completo antes da paginação; datas cronológicas; opção Todos; ações corretas após ordenar; CSV protegido contra fórmulas | ✔ |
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
“Avaliador de Sequêcia – Pulmão – 240.xlsx” e “endereço fixo .xlsx”:
- Linhas lidas da aba **Base de Dados**: **4.566** registros PULMAO válidos e **0** erros. Também foram contadas e mostradas 2.542 de FLOWRACK, 5.191 de SEGREGADO, 45 de STAGING e 11.567 linhas de catálogo sem saldo.
- As sequências importadas são idênticas às da planilha (comparação independente por valor).
- 40 registros da Rua 07 ficam guardados, mas fora das consultas.
- **1.761** endereços físicos conhecidos, **1.166** ocupados (= endereços distintos com saldo, sem Rua 07) e **595** vazios: 43 de controlados + 10 fixos + 542 demais = 595.
- Sequência 4+ irregular: **286**. Fixos válidos: **56**, dos quais 28 com produto incorreto e 38 sem o produto correto.
- Lotes em vários endereços: **812**. Alertas de validade: **425**. Saldo em altura inexistente: 0.

## 2. Verificações de interface (navegador de testes, Chromium do app, origem localhost isolada)

| Nº do requisito | Verificação | Resultado |
|---|---|---|
| 1 | Login abre com Usuário e Senha vazios e o foco em Usuário, inclusive depois de Sair | ✔ |
| 3 | Configurações oferece só “Claro vivo” e “Escuro”; tema escuro aplicado | ✔ |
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
