# DocContab

Aplicação de tela do Power Apps para a gestão dos documentos contabilísticos de um gabinete de contabilidade. É o trabalho final da unidade curricular Desenvolvimento de Aplicações na Cloud (DAC), do CTeSP em Computação Cloud da ESTGL-IPV, ano letivo 2026/27, e retoma o pipeline de documentos desenhado no ano anterior em Sistemas Empresariais e Gestão de Processos (SGEP).

O repositório guarda o código da solução **DocContab**: os scripts que criam o modelo de dados no Dataverse, a definição dos fluxos do Power Automate e, a partir do primeiro incremento de construção, os ecrãs da aplicação em Power Fx YAML, com as ferramentas de verificação herdadas da APP DAC2627.

## Ambiente e solução

A solução vive no ambiente gerido da DAC2627 (organização `org0f43a370.crm4.dynamics.com`, identificador `94d3a652-b3a8-e2dd-9b54-025090fe6659`), separada da solução das fichas. Usa um editor próprio, **DocContab (RGJCA)**, com o prefixo `dcont` e o prefixo de opções `61273`. O editor e o nome único da solução foram decididos a 8 de dezembro de 2026 e não se podem mudar depois de criados.

## Arquitetura

A aplicação é uma só aplicação de tela, com três perfis: o Cliente submete e acompanha os seus documentos, o Funcionário valida e regista exceções, e o Administrador aprova pedidos de acesso, gere utilizadores e fecha períodos. Os dados ficam no Dataverse e os ficheiros numa biblioteca SharePoint, em pastas por cliente, ano, mês do período, tipo de documento e estado. O Dataverse é a fonte de verdade do estado de cada documento e a pasta é o seu reflexo.

O cliente só submete o ficheiro. O nome, a pasta, a entidade e o período são atribuídos automaticamente, e o ATCUD e os outros dados fiscais são lidos pela app (com o leitor de códigos no telemóvel e com o serviço de leitura do App Service no computador) e validados depois pelo funcionário, nunca escritos pelo cliente.

A autenticação é própria da aplicação, sem Microsoft Entra ID, por regra do docente. A palavra-passe é verificada por fluxos do Power Automate no serviço de hash que já existe no Azure App Service (PBKDF2-HMAC-SHA256, 600 000 iterações), e a sessão é um testemunho válido 8 horas. Ficaram de fora o Encodian, por ser pago, a Azure Function, porque a subscrição de estudante não regista o fornecedor `Microsoft.Storage`, e o conector Aprovações, bloqueado pela política do tenant.

## Estrutura

```
dataverse/
  schema.md     Especificação das sete tabelas: colunas, escolhas, relações e chaves alternativas
  modelo.js     Script idempotente que cria o editor, a solução e as tabelas pela Web API
  poc.js        Solução DocContabPoC: tabela de ensaio e fluxos da prova de conceito dos ficheiros
poc/
  scrPocEnsaio.pa.yaml  Ecrã de ensaio da prova (anexos, envio ao fluxo, coluna de ficheiro), para colar no Studio
connector/
  servico_leitura.swagger.json  Definição do conector DocContab-ServicoLeitura
azure/
  servico-leitura/  Serviço de leitura (App Service): código QR da AT, ATCUD no texto do PDF e SHA-256
docs/
  sharepoint.md Site, biblioteca e estrutura de pastas dos ficheiros
  poc-ficheiros.md  Prova de conceito do envio de ficheiros: o que existe, limites e ensaios
```

## Criar ou atualizar o modelo de dados

O `modelo.js` corre num separador do browser aberto em `https://org0f43a370.crm4.dynamics.com`, com a sessão de quem tem permissões de personalização no ambiente. Cola-se o conteúdo na consola das ferramentas de programador e espera-se pelo fim. É idempotente: o que já existe é saltado, por isso volta a correr sem duplicar nada depois de se acrescentar uma coluna ao script.
