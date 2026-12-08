# Prova de conceito do envio de ficheiros

A prova responde a três perguntas antes do incremento 2. A primeira é se uma aplicação de tela consegue enviar ficheiros de qualquer tipo para a biblioteca SharePoint através de um fluxo, e com que limites de tamanho. A segunda é se o movimento entre as pastas de estado mantém o Dataverse e a pasta coerentes, incluindo quando falha. A terceira é como se compara esta solução com as colunas de ficheiro do Dataverse e com o OneDrive, que é a comparação pedida no enunciado. Do resultado sai o limite de tamanho dos ficheiros que falta nos mockups.

## O que existe no ambiente

Tudo o que é da prova está na solução **DocContabPoC**, criada a 8/12/2026 pelo script `dataverse/poc.js`, com o editor `doccontab`. Apaga-se no fim, com a confirmação do Ricardo, sem deixar nada no modelo definitivo.

- **Tabela «Prova de ficheiro»** (`dcont_provaficheiro`, conjunto `dcont_provaficheiros`): cada linha é um ensaio, com numeração `PRV-0001`. Guarda o armazenamento usado, o estado, a pasta base, o nome, a extensão e o tamanho do ficheiro, o caminho, o identificador e o ID do item no SharePoint, a sincronização e o erro do último movimento. Tem ainda a coluna de ficheiro do Dataverse `dcont_ficheiro`, com o máximo de 128 MB, para a comparação.
- **Fluxo DocContabPoC_Enviar** (gatilho Power Apps V2): recebe o ficheiro, a pasta base e o nome final, grava o ficheiro em `DocContab/<pasta base>/1 Recebido` com a ação Criar ficheiro e cria a linha do ensaio com o caminho, o identificador e o tamanho devolvidos pelo SharePoint. Responde à app com `resultado`, `mensagem`, `provaid`, `caminho` e `tamanho`.
- **Fluxo DocContabPoC_Mover** (gatilho Dataverse, alteração da coluna Estado): calcula a pasta do novo estado a partir do caminho atual, garante que a pasta existe (Criar nova pasta), move o ficheiro (Mover ficheiro, com falha em caso de conflito de nomes) e grava o caminho e o identificador novos. Se algo falha, deixa a sincronização em Falhou e guarda o erro.
- **Referências de ligação** `dcont_doccontabsharepoint` e `dcont_doccontabdataverse`, que pertencem à solução DocContab e foram juntadas à prova.

Na ativação do Mover, a ação Criar nova pasta só foi aceite com o parâmetro `parameters/path`, embora a referência do conector mostre `path`. É o mesmo prefixo que as ações Mover ficheiro usam nos parâmetros do corpo.

## Limites conhecidos à partida

A referência do conector SharePoint indica ficheiros até 100 MB e um máximo de 1000 MB transferidos por ligação em cada intervalo de largura de banda. Do lado da app, o tamanho máximo de um anexo é um valor do próprio controlo de anexos, e as chamadas síncronas de uma app a um fluxo esperam no máximo 120 segundos pela resposta. A prova mede onde está, na prática, o limite mais baixo dos três.

## Ensaios

1. **Envio pelo designer do fluxo.** Testar manualmente o DocContabPoC_Enviar com um PDF pequeno, a pasta base `999999990 - Cliente Teste/2026/12/FT` e o nome `20261125_FT_999999990_TESTE-1.pdf`. Esperado: o ficheiro aparece na pasta `1 Recebido`, as pastas intermédias são criadas pela própria ação Criar ficheiro e a linha do ensaio fica com o caminho e o identificador.
2. **Movimento entre estados.** Mudar o estado da linha para Em validação, Validado e Arquivado, um de cada vez. Esperado: o ficheiro passa de pasta em pasta e o caminho gravado acompanha-o. A segunda vez que se entra numa pasta já existente confirma o comportamento da ação Criar nova pasta sobre uma pasta que já lá está.
3. **Movimento falhado.** Renomear o ficheiro à mão no SharePoint e mudar o estado. Esperado: a sincronização fica em Falhou, com o erro guardado, e o ficheiro não se perde.
4. **Nome repetido.** Enviar outra vez o mesmo nome para a mesma pasta. Serve para ver se a ação Criar ficheiro substitui o ficheiro (criando uma versão nova) ou falha. A resposta decide se a app tem de verificar o duplicado antes de enviar.
5. **Formatos.** PDF, JPG, PNG, XML (SAF-T), XLSX e DOCX, um de cada. Esperado: todos chegam intactos e abrem no SharePoint.
6. **Tamanhos.** Ficheiros de 1, 10, 50, 95 e 110 MB, enviados a partir da app. Esperado: falha a partir dos 100 MB do conector, ou antes, se o controlo de anexos ou o tempo de 120 segundos cortarem primeiro. O limite do DocContab fica abaixo do primeiro valor que falhar, com margem.
7. **Coluna de ficheiro do Dataverse.** O mesmo PDF guardado na coluna `dcont_ficheiro` por um formulário da app, para comparar o esforço de construção, as permissões, a pré-visualização e a descarga com a solução SharePoint.

Os ensaios 1 a 4 fazem-se sem app. Os ensaios 5 a 7 precisam de um ecrã de ensaio numa aplicação de tela da prova, com um controlo de anexos que chama o fluxo. Esse ecrã é preparado a seguir.

## Resultados (8/12/2026)

**Ensaio 1, envio pelo designer, positivo.** O Ricardo testou o DocContabPoC_Enviar com um PDF de 293 721 bytes. O ficheiro ficou em `999999990 - Cliente Teste/2026/12/FT/1 Recebido` com o mesmo tamanho que o Dataverse registou, e a ação Criar ficheiro criou sozinha as quatro pastas intermédias que faltavam. O identificador devolvido pelo SharePoint é o caminho do ficheiro codificado duas vezes, e o ID do item foi 6. A numeração automática da tabela de ensaio começou em `PRV-1000`, porque o Dataverse começa as sequências em 1000 quando não se define a semente.

**Ensaio 2, movimento entre estados, positivo.** O estado passou por Em validação, Validado, Arquivado e outra vez Em validação. O ficheiro acompanhou cada mudança e o caminho gravado no Dataverse ficou sempre certo. Cada execução do Mover levou cerca de 12 segundos, 11 dos quais na ação Mover ficheiro, que é assíncrona no SharePoint. Na volta a uma pasta que já existia, a ação Criar nova pasta terminou com êxito em 0,2 segundos, o que confirma que pode ser chamada sempre, sem verificar antes se a pasta existe.

**Ensaio 3, movimento falhado, positivo depois de uma correção.** Com o ficheiro renomeado diretamente no SharePoint, a mudança de estado deixou a sincronização em Falhou, o caminho gravado ficou intacto e o ficheiro não se perdeu. A primeira versão do tratamento de erro gravava o resultado inteiro do bloco Tentar, cortado aos 3900 carateres, e o corte deixava de fora a ação que tinha falhado. O fluxo passou a filtrar as ações falhadas e a gravar só o nome e a mensagem de cada uma, e a repetição do ensaio gravou «Mover_ficheiro: Failed to verify the existence of source object… The system cannot find the file specified». Com o nome original reposto, voltar a gravar o mesmo estado disparou outra vez o fluxo e o ficheiro chegou à pasta certa, com a sincronização reposta e o erro limpo.

**Ensaios do Ricardo às 12:05, 12:07 e 12:09.** As duas primeiras execuções do Enviar falharam na ação Criar ficheiro com o erro 400 do SharePoint «The file or folder name … contains invalid characters». A pasta tinha um espaço à frente (` 999999990 - Cliente Teste`) e o nome vinha sem a extensão `.pdf`. A recusa veio do espaço, porque o SharePoint não aceita nomes de pasta começados ou acabados em espaço. Nas duas execuções o tratamento de erro correu, mas o histórico mostrou-as como «Succeeded», porque o fluxo terminava na resposta de erro à app. Na segunda, a resposta de erro aparece como não executada, sem explicação no histórico. A terceira, com os dados certos, criou o ensaio `PRV-1001` e um ficheiro novo em `1 Recebido` (item 42). Como o primeiro ficheiro já estava em `4 Arquivado`, não houve conflito de nomes. A tabela de ensaio aceitou duas linhas com o mesmo nome porque não tem a chave alternativa do Documento. No modelo definitivo, o par NIF do emitente e ATCUD recusaria o duplicado.

**Ensaio 4, nome repetido, feito às 15:10.** O Ricardo repetiu o envio das 12:09 com o mesmo PDF, a mesma pasta e o mesmo nome, quando o ficheiro do PRV-1001 ainda estava em `1 Recebido`. A ação Criar ficheiro não falhou nem avisou. Substituiu o conteúdo do ficheiro existente, que passou da versão 1.0 para a 2.0 e manteve o item 42, e o fluxo criou a linha `PRV-1002` com o mesmo caminho e o mesmo item do `PRV-1001`. Ficaram assim duas linhas a apontar para um só ficheiro, e a primeira que mudasse de estado levaria o ficheiro consigo e deixaria a outra com um caminho morto. O controlo de duplicados não pode, portanto, ficar entregue ao SharePoint. A linha `PRV-1002` foi apagada a seguir, com o acordo do Ricardo, e o ficheiro ficou com o `PRV-1001`.

Os dois fluxos foram corrigidos a seguir. O Enviar limpa os espaços à volta da pasta e do nome com `trim()`, e os dois terminam como «Failed», com a mensagem do erro, depois de responderem à app ou de marcarem a falha. Assim o histórico de execuções mostra os erros como erros.

### O que os resultados decidem para o DocContab

- O identificador de ficheiro do conector depende do caminho. Um ficheiro renomeado ou movido à mão no SharePoint parte a referência guardada no Dataverse. O DocContab passa a guardar também o ID do item da biblioteca, que não muda, e o fluxo de movimento lê o caminho atual a partir desse ID antes de mover. A biblioteca deve ainda limitar a edição manual ao gabinete, para que os movimentos sejam feitos só pelos fluxos.
- O reprocessamento de um movimento falhado é voltar a gravar o estado atual, porque o gatilho do Dataverse dispara mesmo quando o valor não muda. Um botão Reprocessar na app basta para isso.
- O tratamento de erro grava só as mensagens das ações falhadas, nunca o resultado inteiro do bloco.
- A numeração automática do Documento precisa de uma semente, para começar em `DOC-000001` e não em `DOC-001000`.
- O nome do ficheiro e o caminho da pasta nunca são escritos à mão. A app e o fluxo constroem-nos a partir dos dados do documento (data, tipo, NIF, ATCUD e a extensão do ficheiro carregado) e do cliente, e o fluxo limpa e valida o resultado antes de o enviar ao SharePoint.
- A ação Criar ficheiro substitui sem avisar um ficheiro com o mesmo nome na mesma pasta. No DocContab essa colisão não pode acontecer, porque o nome provisório leva a referência única do documento (`DOC-000123`) e o nome definitivo só é dado depois de a chave do NIF do emitente e do ATCUD aceitar o documento no Dataverse. A mudança de nome e de pasta faz-se com Mover ficheiro e com o conflito de nomes em «falhar», que recusa substituir um ficheiro que já lá esteja.
- Um fluxo com tratamento de erro termina como «Failed» depois de tratar o erro, para que o histórico de execuções e as métricas mostrem as falhas.
- Com cerca de 12 segundos por movimento, a app não espera pelo movimento. Mostra o estado novo de imediato, marca a sincronização como Pendente e atualiza quando o fluxo termina.

## Leitura automática do ATCUD (acrescentada a 8/12/2026)

O Ricardo decidiu que o cliente só submete o ficheiro e que o ATCUD é sempre lido pela app, para ser validado depois pelo funcionário, nunca escrito pelo cliente. No telemóvel o leitor de códigos do Power Apps resolve. No computador a Microsoft não suporta esse controlo no navegador, e o «Web barcode scanner» antigo não lê códigos QR. Por isso a prova ganhou o serviço de leitura de documentos (`azure/servico-leitura/`), uma aplicação web nova no mesmo plano F1 do serviço de hash, separada dele. Recebe o ficheiro do fluxo de envio, descodifica o código QR das imagens e dos PDF, procura o ATCUD na camada de texto quando o código QR não é uma imagem, e calcula o hash SHA-256, o que resolve também a pendência do hash. Nos testes locais, os seis ficheiros de exemplo deram o resultado esperado. Os ensaios seguintes fazem-se depois de o serviço estar publicado:

8. **Leitura no App Service.** O fluxo de envio chama o serviço e grava os dados lidos. A medir: o tempo da primeira chamada depois de o F1 adormecer, o tempo das seguintes, e o tamanho máximo que passa pelo conector personalizado.
9. **Faturas reais.** PDF digitais de vários programas de faturação, digitalizações e fotografias do telemóvel, da pasta de documentos do ano passado. A medir: a percentagem lida pelo código QR, pelo texto e não lida, que vai para o relatório.

O fluxo DocContabPoC_Enviar passou a chamar o serviço a 8/12/2026, pelo conector DocContab-ServicoLeitura e pela referência `dcont_doccontabservicoleitura`. A leitura corre em paralelo com a gravação no SharePoint, e uma leitura falhada não impede o registo do ensaio: a linha fica com o método «Serviço falhou» e a resposta de erro, para o funcionário completar os dados. A tabela de ensaio ganhou as colunas do hash SHA-256, do método de leitura, do ATCUD, do NIF do emitente, do tipo, da data e do total lidos, da duração da chamada vista pelo fluxo (que serve o ensaio 8) e da resposta do serviço, cortada aos 3900 carateres. A resposta à app leva também o método e o ATCUD. Nos ensaios 8 e 9, cada envio usa um nome de ficheiro novo, porque o ensaio 4 mostrou que um nome repetido substitui o ficheiro que lá está.

## Fora da prova, por agora

O OneDrive entra na comparação com um fluxo igual ao do SharePoint, mas a ligação OneDrive que existe no ambiente é da conta da Câmara, e é preciso uma ligação nova com a conta da escola.
