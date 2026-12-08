# Modelo de dados do DocContab

Solução `DocContab` no ambiente da DAC2627 (`org0f43a370.crm4.dynamics.com`), com um editor próprio, **DocContab (RGJCA)**, prefixo `dcont` e prefixo de opções `61273` (os valores das escolhas começam em 612 730 000). O editor é separado do DAC CC MB (prefixo `dac`) das fichas por duas razões. A primeira é que a tabela `dac_utilizador` já existe e o trabalho final precisa de uma tabela de utilizadores própria, com outros perfis e outro ciclo de vida da conta. A segunda é que o trabalho final tem de ser exportável e avaliável por si, sem dependências escondidas da solução das fichas. O prefixo de um editor não se pode mudar depois de criado, e por isso ficou decidido antes de qualquer tabela (8/12/2026).

O modelo é criado pelo script `dataverse/modelo.js`, idempotente, corrido num separador aberto na organização com a sessão do Ricardo. Foi criado a 8/12/2026 numa só execução, com 91 operações sem erros, e verificado depois pela Web API: as sete tabelas estão na solução com as colunas desta especificação, as quatro colunas do Utilizador estão protegidas e as cinco chaves alternativas ficaram com o índice ativo. Os nomes dos conjuntos de entidades, que a app e os fluxos usam, são `dcont_utilizadors`, `dcont_entidades`, `dcont_periodos`, `dcont_documentos`, `dcont_dadosfiscaises`, `dcont_excecaos` e `dcont_logatividades`. Todas as tabelas são de propriedade do utilizador, como nas fichas, para que as funções de segurança possam limitar a leitura e a escrita por nível (utilizador, unidade de negócio, organização).

O Dataverse é a fonte de verdade sobre o estado de cada documento. As pastas da biblioteca SharePoint são o reflexo físico desse estado, e o caminho e o identificador do ficheiro são sempre os que o último movimento devolveu, nunca um endereço calculado à mão.

## 1. Utilizador (`dcont_utilizador`)

Quem entra na app com a autenticação própria. A palavra-passe nunca é guardada: o fluxo de definição de palavra-passe pede ao serviço de hash (App Service, PBKDF2-HMAC-SHA256, 600 000 iterações, sal de 16 bytes) o hash e o sal, e são estes que ficam na tabela, em colunas com segurança ao nível da coluna. O mesmo se aplica ao testemunho de sessão e ao código de recuperação.

- `dcont_nome` (nome principal, texto 100, obrigatório).
- `dcont_email` (texto 100, formato email, obrigatório). É a chave alternativa `dcont_chave_utilizador_email`, por isso um email só existe uma vez. Os fluxos gravam-no sempre em minúsculas.
- `dcont_perfil` (escolha, obrigatória): Cliente, Funcionário, Administrador. Por omissão, Cliente.
- `dcont_estadoconta` (escolha, obrigatória): Pendente, Ativa, Recusada, Inativa. Por omissão, Pendente, porque as contas criadas no ecrã de registo ficam à espera da aprovação do administrador.
- `dcont_entidade` (pesquisa para Entidade): a empresa de um utilizador com o perfil Cliente.
- `dcont_aprovadopor` (pesquisa para Utilizador) e `dcont_dataaprovacao` (data e hora).
- `dcont_passwordhash` e `dcont_passwordsalt` (texto 100, protegidas), `dcont_iteracoes` (inteiro) e `dcont_algoritmo` (texto 30).
- `dcont_tentativasfalhadas` (inteiro) e `dcont_bloqueadoate` (data e hora). Cinco tentativas falhadas bloqueiam a conta 15 minutos. Uma falha do serviço de hash não conta como tentativa.
- `dcont_sessaotoken` (texto 64, protegida) e `dcont_sessaoexpira` (data e hora), para a sessão de 8 horas.
- `dcont_recuperacaohash` (texto 100, protegida) e `dcont_recuperacaoexpira` (data e hora), para o código de recuperação de palavra-passe, guardado também só como hash.
- `dcont_ultimoacesso` (data e hora).

## 2. Entidade (`dcont_entidade`)

A empresa cliente do gabinete.

- `dcont_nome` (nome principal, texto 160, obrigatório): a denominação.
- `dcont_nif` (texto 9, obrigatório): chave alternativa `dcont_chave_entidade_nif`.
- `dcont_email` (texto 100, formato email) e `dcont_telefone` (texto 20, formato telefone).
- `dcont_ativa` (sim/não, por omissão Sim).
- `dcont_caminhopasta` (texto 400) e `dcont_idpasta` (texto 200): a pasta raiz do cliente na biblioteca, com o nome `NIF - Nome`, preenchidos pelo fluxo que a cria.

## 3. Período (`dcont_periodo`)

O período contabilístico mensal. Não depende da data do documento: uma fatura de 28 de novembro entregue em dezembro pode ser lançada no período de dezembro, e é o período que decide a pasta do mês.

- `dcont_nome` (nome principal, texto 20, obrigatório), por exemplo `2026-12`.
- `dcont_ano` e `dcont_mes` (inteiros, obrigatórios): juntos formam a chave alternativa `dcont_chave_periodo_anomes`.
- `dcont_datalimite` (só data): a data até à qual os clientes entregam os documentos do período.
- `dcont_estado` (escolha, obrigatória): Aberto, Em fecho, Fechado. Por omissão, Aberto.
- `dcont_datafecho` (data e hora) e `dcont_fechadopor` (pesquisa para Utilizador).

## 4. Documento (`dcont_documento`)

O centro do modelo. Todas as contagens do ecrã de estatísticas e todas as verificações de duplicados fazem-se sobre estas colunas, no Dataverse, e não na app.

- `dcont_referencia` (nome principal, numeração automática `DOC-{SEQNUM:6}`): o identificador interno, usado no nome do ficheiro quando o documento não tem ATCUD. A semente da sequência foi posta em 1 a 8/12/2026, tal como na Exceção e no Registo de atividade, porque sem ela o Dataverse começa em 1000 (a prova de conceito começou em `PRV-1000`).
- `dcont_iditemsharepoint` (inteiro, criado a 8/12/2026): o ID do item na biblioteca. Ao contrário do identificador de ficheiro, que é o caminho codificado, não muda quando o ficheiro é renomeado ou movido, e é por ele que o fluxo de movimento encontra o ficheiro (resultado do ensaio 3 da prova de conceito).
- `dcont_entidade` (pesquisa para Entidade, obrigatória, a eliminação da entidade fica impedida enquanto tiver documentos).
- `dcont_periodo` (pesquisa para Período, eliminação impedida).
- `dcont_submetidopor` e `dcont_validadopor` (pesquisas para Utilizador).
- `dcont_tipodocumento` (escolha, obrigatória): FT Fatura, FS Fatura simplificada, FR Fatura-recibo, NC Nota de crédito, ND Nota de débito, RC Recibo, OU Outro.
- `dcont_natureza` (escolha): Compra, Venda, Por determinar. A leitura do código QR decide-a comparando o NIF da entidade com o do emitente e o do adquirente.
- `dcont_atcud` (texto 100), `dcont_nifemitente` e `dcont_nifadquirente` (texto 20, para caber um número de identificação estrangeiro), `dcont_datadocumento` (só data).
- Chave alternativa `dcont_chave_documento_atcud` sobre `dcont_nifemitente` e `dcont_atcud`. Segundo a documentação da Microsoft, quando uma coluna da chave é nula a unicidade não é verificada, e é isso que se quer: os documentos sem ATCUD não colidem entre si, e dois documentos com o mesmo par NIF e ATCUD são recusados pelo próprio Dataverse.
- `dcont_estado` (escolha, obrigatória): Recebido, Em validação, Validado, Arquivado, Exceção. Por omissão, Recebido. As pastas chamam-se `1 Recebido`, `2 Em validação`, `3 Validado`, `4 Arquivado` e `Exceção`.
- `dcont_origem` (escolha, «Origem dos dados»): Por ler, Código QR (telemóvel), Código QR (ficheiro), Texto do ficheiro, Completado pelo funcionário. Por omissão, Por ler. Diz de onde vieram os dados fiscais, que o cliente nunca escreve (ver a secção seguinte).
- `dcont_nomeficheiro` (texto 255), `dcont_extensao` (texto 10, preenchida pelo fluxo de envio), `dcont_tamanhobytes` (inteiro) e `dcont_hashsha256` (texto 64).
- `dcont_caminhosharepoint` (texto 1000) e `dcont_idsharepoint` (texto 200).
- `dcont_sincronizacao` (escolha): Sincronizado, Pendente, Falhou, e `dcont_erromovimento` (texto longo). É o registo do risco de desencontro entre a pasta e o estado: um movimento que falha deixa o documento em Falhou, com o erro, para reprocessamento.
- `dcont_datavalidacao` e `dcont_dataarquivo` (data e hora), `dcont_observacoes` (texto longo).

### Atribuição automática dos dados, do nome e da pasta

O cliente só submete o ficheiro (decisão do Ricardo, 8/12/2026). Tudo o resto é atribuído pela app e pelos fluxos: a entidade sai da sessão, o período sai da data de submissão, e o ATCUD, os NIF, o tipo e a data do documento são lidos automaticamente e validados depois pelo funcionário. O cliente nunca os escreve à mão.

- No telemóvel, o leitor de códigos do Power Apps lê o código QR com a câmara e a app preenche os dados (origem Código QR (telemóvel)).
- No computador, onde a Microsoft não suporta o leitor de códigos no navegador, o fluxo de envio entrega o ficheiro ao serviço de leitura do App Service (`azure/servico-leitura/`), que descodifica o código QR das imagens e dos PDF (origem Código QR (ficheiro)) ou, em último caso, encontra o ATCUD na camada de texto do PDF (origem Texto do ficheiro). O mesmo serviço calcula o `dcont_hashsha256`.
- O que não for lido fica Por ler, e o funcionário completa os dados na validação, ao lado da pré-visualização do documento (origem Completado pelo funcionário).

O ficheiro entra com um nome provisório, `<data de submissão>_<referência>.<extensão>` (por exemplo `20261208_DOC-000123.pdf`), na pasta `SEM-ATCUD/1 Recebido` do período, porque a referência interna é única e nunca colide. Quando o ATCUD fica conhecido, por leitura ou na validação, o fluxo verifica o duplicado pela chave alternativa, renomeia o ficheiro para o nome definitivo (data do documento, tipo, NIF do emitente e ATCUD) e move-o para a pasta do tipo. O nome e o caminho nunca são escritos à mão, nem pelo cliente nem pelo funcionário.

Correção ao handoff: no handoff, «sem ATCUD» aparecia como um valor do tipo de documento. Aqui o tipo é sempre o tipo real (uma fatura estrangeira é FT, sem ATCUD), e a pasta `SEM-ATCUD` decide-se pela coluna ATCUD vazia. Assim as estatísticas por tipo não misturam o tipo com a falta do código. Entraram também FS e ND, que são tipos válidos do código QR e muito frequentes nos documentos reais (a FS é a fatura do supermercado).

## 5. Dados fiscais (`dcont_dadosfiscais`)

Os valores do documento, numa relação de um para um. O Dataverse não tem relações de um para um nativas, por isso a relação é uma pesquisa obrigatória para o Documento com uma chave alternativa sobre essa pesquisa (`dcont_chave_dadosfiscais_documento`), que impede um segundo registo para o mesmo documento. Eliminar o documento elimina os seus dados fiscais.

- `dcont_nome` (nome principal, texto 40): a referência do documento.
- `dcont_documento` (pesquisa para Documento, obrigatória).
- `dcont_espacofiscal` (texto 10): PT, PT-AC, PT-MA ou o código do país.
- `dcont_basetributavel`, `dcont_totaliva`, `dcont_retencao` e `dcont_total` (decimais com 2 casas). São decimais e não moeda, para não arrastar a tabela de moedas do Dataverse para um modelo que só usa euros.
- `dcont_codigoqr` (texto longo): o texto completo lido do código QR, guardado para auditoria.

## 6. Exceção (`dcont_excecao`)

Os problemas encontrados na validação, com os níveis e prazos herdados dos níveis de serviço do trabalho de SGEP.

- `dcont_referencia` (nome principal, numeração automática `EXC-{SEQNUM:5}`).
- `dcont_documento` (pesquisa para Documento, obrigatória, eliminação em cascata).
- `dcont_nivel` (escolha, obrigatória): N1 Formato, N2 Dados, N3 Suspeita.
- `dcont_motivo` (texto longo, obrigatório) e `dcont_resolucao` (texto longo).
- `dcont_estado` (escolha, obrigatória): Aberta, Em tratamento, Resolvida.
- `dcont_prazo` (data e hora), calculado pelo fluxo: 1 dia útil para N2, 24 horas para N3.
- `dcont_registadapor` e `dcont_resolvidapor` (pesquisas para Utilizador), `dcont_dataresolucao` (data e hora).

## 7. Registo de atividade (`dcont_logatividade`)

O rasto de auditoria, escrito só pelos fluxos.

- `dcont_referencia` (nome principal, numeração automática `LOG-{SEQNUM:7}`).
- `dcont_tipo` (escolha, obrigatória): Entrada, Entrada falhada, Registo de conta, Aprovação de conta, Submissão, Mudança de estado, Movimento de ficheiro, Exceção, Fecho de período, Descarga, Outro.
- `dcont_resultado` (escolha): Sucesso, Falha.
- `dcont_detalhe` (texto longo) e `dcont_idexecucao` (texto 100, o identificador da execução do fluxo).
- `dcont_reprocessado` (sim/não), para os movimentos falhados já tratados.
- `dcont_utilizador`, `dcont_documento` e `dcont_entidade` (pesquisas). Eliminar um destes registos deixa a linha do registo, só sem a ligação.

## Relações

Uma Entidade tem muitos Documentos e muitos Utilizadores com o perfil Cliente. Um Período tem muitos Documentos. Um Utilizador submete e valida muitos Documentos, regista e resolve Exceções, aprova outros Utilizadores e fecha Períodos. Um Documento tem um registo de Dados fiscais e muitas Exceções. O Registo de atividade aponta, quando se aplica, para o utilizador, o documento e a entidade.
