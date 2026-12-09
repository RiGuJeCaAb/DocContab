# Serviço de leitura de documentos do DocContab

Aplicação Node.js que recebe um ficheiro submetido ao DocContab e devolve o que dele se consegue ler automaticamente. Existe porque o cliente nunca escreve dados à mão: só submete o ficheiro, e o ATCUD e os outros dados fiscais são lidos pela app e validados depois pelo funcionário. No telemóvel, o leitor de códigos do Power Apps lê o código QR com a câmara. No computador esse controlo não funciona (a documentação da Microsoft diz que o leitor de códigos não é suportado nos navegadores de computador), e a leitura tem de vir do próprio ficheiro. É isso que este serviço faz.

## O que lê

- **Código QR da AT**, nas imagens (JPEG e PNG, incluindo fotografias inclinadas), nas imagens dentro de um PDF, digitalizações incluídas, e, quando a página não tem o código QR em imagem, na própria página desenhada a 144 ppp. Este último caminho apanha os códigos QR desenhados com retângulos e os escritos com uma fonte de código de barras, como os das faturas da EDP. Se a imagem tiver mais de um código QR, como um de pagamento antes do fiscal, o serviço procura também em cada quarto da imagem. Quando o encontra, devolve todos os campos da mensagem definidos nas especificações técnicas da AT para a Portaria n.º 195/2020: NIF do emitente e do adquirente, país, tipo, estado, data, identificação do documento, ATCUD, espaço fiscal, bases e IVA por taxa, total de impostos, total, retenção e número do certificado.
- **ATCUD impresso**, na camada de texto dos PDF emitidos por software, quando o código QR não se consegue ler de nenhuma das formas anteriores.
- **Hash SHA-256** do ficheiro, sempre, mesmo quando nada mais é lido. É o hash que fica no Documento.

O que não é lido não é adivinhado. Uma fotografia HEIC do iPhone, um PDF digitalizado sem código QR legível ou um formato sem leitura automática devolvem só o hash e um aviso, e o funcionário completa os dados na validação. Os ensaios de 8/12/2026 sobre seis ficheiros de exemplo deram o resultado esperado em todos: quatro lidos pelo código QR (PNG, fotografia JPEG, PDF digital e digitalização), um pelo texto (PDF com o código QR a vetores) e um recusado (código QR que não é de fatura). A digitalização foi a mais lenta, com 0,7 segundos. A 9/12/2026 a versão 1.1.0 passou a desenhar as páginas, e o PDF a vetores passou a ser lido pelo código QR. Das quatro faturas reais da pasta de testes do Ricardo, três já eram lidas pelo código QR em imagem e a quarta, uma fatura da EDP com o código QR escrito numa fonte, passou a ser lida também, em 1,9 segundos no ambiente de trabalho do Claude. Esse PDF traz duas faturas (eletricidade e gás), e o serviço avisa quando encontra mais de um código QR fiscal no mesmo ficheiro (`documentosQR`).

## Interface

| Rota | Corpo | Resposta |
|---|---|---|
| `POST /api/ler` | `{"nome", "conteudo"}`, conteúdo em Base64 | `{"nome", "sha256", "tamanho", "tipoFicheiro", "metodo", "atcud", "dados", "mensagemQR", "avisos"}` |
| `GET /api/estado` | — | `{"estado": "ok"}`, sem chave |

`metodo` é `qr`, `texto` ou `nenhum`. `dados` só vem preenchido quando o código QR foi lido. O pedido aceita até 40 MB de JSON, perto de 30 MB de ficheiro, um valor acima do limite que a prova de conceito vai fixar para o DocContab.

`/api/ler` exige o cabeçalho `x-api-key` igual à definição `DOC_CHAVE_API` da aplicação web. A chave é gerada na Cloud Shell, fica só na definição da aplicação web e na ligação do conector personalizado, e nunca entra no código, no repositório ou em documentos. Os registos guardam o tipo, o tamanho, o método e a duração de cada leitura, nunca o conteúdo nem os dados lidos.

## Porque é um serviço separado do serviço de hash

O serviço de hash das palavras-passe (`dac2627-hash-2060`) não tem dependências e aceita no máximo 4 KB por pedido, de propósito: quanto menos código tiver, menos superfície de ataque tem um serviço que trata palavras-passe. A leitura de documentos precisa de bibliotecas (pdf.js, jsQR, jpeg-js, pngjs) e de aceitar ficheiros grandes. Juntar as duas coisas obrigava o serviço das palavras-passe a carregar essas bibliotecas e esses limites. As duas aplicações partilham o mesmo plano F1 gratuito e o mesmo grupo de recursos.

## Onde está

Azure App Service `doccontab-leitura-23372`, grupo de recursos `rg-dac2627`, plano `plan-dac2627` (Linux, F1 gratuito), região `spaincentral`, Node 22, só HTTPS, TLS 1.2 no mínimo, FTP desligado. Publicado a 8/12/2026 com os comandos abaixo. Uma segunda aplicação igual, `doccontab-leitura-8047`, criada por engano na mesma sessão, foi apagada logo a seguir. O conector personalizado que a chama é o **DocContab-ServicoLeitura** (`shared_dcont-5Fdoccontab-2Dservicoleitura-5F8e4ce826bfe060bc`), criado a 8/12/2026 dentro da solução DocContab, a partir da definição em `connector/servico_leitura.swagger.json`. Tem de ser criado dentro da solução: um conector criado na página «Conectores personalizados» fica fora do Dataverse e não pode ser juntado depois, e a documentação da Microsoft exige-o para exportar as referências de ligação. A primeira tentativa, feita por essa página, foi apagada, tal como uma segunda que ficou com o nome «DocContab-ServicoLeitura - 1» por causa da primeira. A ligação com a chave foi criada pelo Ricardo a 8/12/2026, e os fluxos usam-na através da referência de ligação `dcont_doccontabservicoleitura` («DocContab · Serviço de leitura»), que está nas soluções DocContab e DocContabPoC.

## Publicar (Cloud Shell, Bash)

Os comandos são de Bash. Se a Cloud Shell abrir em PowerShell (o símbolo começa por `PS`), escreve-se `bash` antes de colar o bloco: em PowerShell a forma `RG=rg-dac2627` não define variáveis, e todos os comandos `az` param por falta do grupo de recursos (aconteceu a 8/12/2026, sem criar nada).

O plano `plan-dac2627` (Linux, F1) e o grupo de recursos `rg-dac2627` já existem, porque são os do serviço de hash. A instalação das dependências é feita pelo próprio App Service durante a publicação (`SCM_DO_BUILD_DURING_DEPLOYMENT`). Desde a versão 1.1.0 isso inclui o `@napi-rs/canvas`, o módulo nativo que o pdf.js usa para desenhar páginas em Node.js (cerca de 32 MB para Linux x64), sem o qual os códigos QR que não são imagens ficavam por ler.

```bash
RG=rg-dac2627; APP=doccontab-leitura-$RANDOM; echo $APP
az webapp create -g $RG -p plan-dac2627 -n $APP --runtime "NODE:22-lts" -o none
az webapp update -g $RG -n $APP --https-only true -o none
az webapp config set -g $RG -n $APP --ftps-state Disabled --min-tls-version 1.2 -o none
az webapp config appsettings set -g $RG -n $APP --settings DOC_CHAVE_API=$(openssl rand -hex 32) SCM_DO_BUILD_DURING_DEPLOYMENT=true -o none
git clone --depth 1 https://github.com/RiGuJeCaAb/DocContab.git && cd DocContab/azure/servico-leitura
zip -q ~/leitura.zip package.json package-lock.json server.js leitura.js qr.js
az webapp deploy -g $RG -n $APP --src-path ~/leitura.zip --type zip
curl -s https://$APP.azurewebsites.net/api/estado
```

A chave fica guardada só na aplicação web. Para a pôr na ligação do conector, lê-se no portal (Aplicação web › Definições › Variáveis de ambiente › `DOC_CHAVE_API`) ou com `az webapp config appsettings list -g $RG -n $APP --query "[?name=='DOC_CHAVE_API'].value" -o tsv`, e copia-se diretamente para a ligação, sem passar por nenhum documento.

O F1 tem 60 minutos de CPU por dia e adormece quando não é usado, por isso a primeira leitura depois de uma pausa demora alguns segundos a mais. Para o volume de uma demonstração chega com folga.

### Atualizar o serviço que já existe

```bash
cd ~ && rm -rf DocContab && git clone --depth 1 https://github.com/RiGuJeCaAb/DocContab.git && cd DocContab/azure/servico-leitura
zip -q ~/leitura.zip package.json package-lock.json server.js leitura.js qr.js
az webapp deploy -g rg-dac2627 -n doccontab-leitura-23372 --src-path ~/leitura.zip --type zip
curl -s https://doccontab-leitura-23372.azurewebsites.net/api/estado
```

A chave e as outras definições ficam como estão, porque a publicação só troca o código.

## Testes

```bash
npm install
npm test                       # 16 testes: interpretação do QR, ATCUD no texto, seis ficheiros, chave, erros, ponta a ponta
python3 test/gerar_fixtures.py # volta a gerar as faturas de exemplo (dados fictícios), precisa de qrcode, pillow e reportlab
```
