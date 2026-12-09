# Regras operacionais implementadas

Cada regra existe em **um único lugar** no código. Entre parênteses está o arquivo responsável.

## Endereços (`frontend/js/domain/physical.js`)
- O formato é `RR.PP.AA` (rua, posição, altura), com zeros à esquerda preservados. Entradas como `3.21.5` ou `03-21-05` são normalizadas para `03.21.05`.
- As alturas vão de `00` a `06`. Altura acima de 06 é erro de importação.
- A **Rua 07** fica fora das consultas, mapas, ocupação, estoque operacional e contagem de vazios. Os registros continuam guardados internamente e nos backups.
- **Posições que começam na altura 04** (só existem 04, 05 e 06): Rua 01: 50 e 52 · Rua 02: 49, 50, 51 e 52 · Rua 03: 49 e 51 (ímpar), 22 e 24 (par) · Rua 04: 21 a 24 · Rua 05: 21 a 24 · Rua 06: 21 e 23. No mapa, as alturas inexistentes aparecem hachuradas e nunca contam como vaga, endereço operacional ou destino.
- A **base física conhecida** reúne as posições (`RR.PP`) já vistas em algum relatório, no cadastro fixo ou na tabela acima. Cada posição conhecida tem as alturas 00–06, menos as exceções. Nenhuma rua ou posição é inventada. As posições continuam conhecidas mesmo quando os produtos somem dos relatórios.
- Saldo positivo em altura inexistente é preservado como **divergência** (*Alertas → Conferência*). Ele não conta como ocupação.

## Vazios (`frontend/js/domain/analysis.js`)
- Um endereço físico conhecido é **vazio** quando, no último relatório aplicado, não tem nenhum registro com saldo positivo. Linhas com saldo zero não esvaziam um endereço que tem outro produto com saldo.
- A contagem é por **endereço distinto**. Rua 07 e alturas inexistentes ficam de fora. Endereços **bloqueados** não contam como vazios.
- Categorias: **área de controlados**, **endereço fixo** e **demais**. A soma das três é igual ao total. Um endereço fixo dentro da área de controlados conta como *controlados*.
- Antes da primeira importação, nenhum endereço é tratado como vazio: o status é “sem informação”.

## Controlados
- **Área de controlados** (endereço): Rua 03, lados ímpar e par, alturas 03 a 06, respeitando as exceções físicas (49, 51, 22 e 24 só têm 04 a 06).
- **Produto controlado** (classificação): código incluído no cadastro *Controlados → Produtos classificados como controlados*, ou coluna Grupo/Controlado do relatório com o valor “CONTROLADO(S)”. **A classificação nunca é deduzida da localização.**
- Um produto controlado com saldo fora da área gera um aviso próprio.

## Sequência
- Vale a sequência informada na planilha. Ela **não é recalculada** por validade, quantidade ou lote. Precisa ser um inteiro positivo; ausente ou inválida é erro de importação e nunca vira 1.
- **Irregularidade 4+**: sequência ≥ 4, com saldo positivo, nas alturas 00–04. Nas alturas 05–06 é regular. A sequência 3 nunca gera essa irregularidade.
- Arquivo sem coluna de sequência (ex.: PDF do WMS): a sequência fica “sem sequência”. A revisão exige complementar na grade ou confirmar a aplicação sem ela.

## Endereços fixos
- Colunas: **COD** (código), **DESCRIÇÃO** (nome), **END** (endereço do *flowrack*) e **END FIXO** (endereço fixo do *pulmão*), além de Obs, opcional.
- O cadastro só muda por edição, importação explícita (mesclar ou substituir) ou restauração de backup. Ele **não** muda ao importar estoque.
- **Produto incorreto no fixo**: há produto com saldo diferente do esperado. A tela mostra o endereço, os produtos encontrados (registros repetidos somados), o produto esperado, se ele está ausente ou também presente, e **todas as localizações do código esperado em sequência 1 com saldo positivo**, com a quantidade de cada uma. Outras sequências nunca entram nessa lista. Se não houver nenhuma, isso é informado.
- **Fixos sem produto correto**: fixos válidos onde o produto esperado não tem saldo.

## Fora do endereço correto
Cada tipo é listado separadamente: produto incorreto no fixo, controlado fora da área e produto em endereço bloqueado. A irregularidade de sequência tem página própria.

## Lotes em vários endereços
Agrupa por código, lote e validade. Mostra os grupos com saldo positivo em **mais de um endereço distinto**; várias linhas no mesmo endereço contam como um endereço. O cálculo é refeito a cada importação.

## Validades
Considera produtos com saldo positivo **vencidos** ou com vencimento em até **14 meses de calendário**, contados a partir de hoje. O cálculo de meses trata viradas de mês e de ano, inclusive fim de mês e ano bissexto.

## Importação (`frontend/js/import/`)
- Cada relatório confirmado **substitui integralmente** o estoque. A gravação é **atômica**: uma única transação do IndexedDB, então uma falha mantém o estoque anterior.
- **Avaliador de Sequência**: usa a aba detalhada “Base de Dados” e ignora as abas de resumo. Só o setor **PULMAO** compõe o pulmão. As linhas de FLOWRACK, SEGREGADO e STAGING e as linhas de catálogo sem endereço e sem saldo são contadas e mostradas na revisão, nunca descartadas em silêncio.
- **PDF “WMS: Lote e Validade dos Produtos”**: PRODUTO vai para código, DESCRIÇÃO para nome, FORNECEDOR para fornecedor, ENDEREÇO para endereço do pulmão, ESTOQUE para quantidade, LOTE para lote e VALIDADE para validade. “ENDEREÇO DE LINHA” e “MOTIVO SEGREGADO” não são usados.
- Linhas com erro aparecem com o número da linha, o motivo e os dados. Só são desconsideradas por **escolha explícita e confirmação**, e ficam registradas no histórico. Cancelar não altera nada. Uma importação sem registros válidos é bloqueada.
- Cabeçalhos repetidos, rodapés e totais são reconhecidos e não contam como erro.

## Sugestões de organização (`frontend/js/domain/suggestions.js`)
- Prioridade máxima: **sequência 1 nas alturas 05/06**, para descer a 00–04. Depois vêm controlado fora da área, liberar endereço fixo e sequência 4+ em 00–04 (subir a 05/06).
- Destinos possíveis: só endereços existentes, vazios no último relatório e não bloqueados. O destino respeita o vínculo fixo: um fixo só recebe o próprio produto, que tem preferência. A área de controlados fica reservada aos produtos controlados. Cada destino é sugerido uma única vez.
- Os relatórios não informam capacidade. Por isso, toda sugestão pede **confirmação de disponibilidade e capacidade no local**.
