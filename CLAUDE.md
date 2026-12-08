# Instruções para o Claude

Repositório do DocContab, o trabalho final da DAC 2026/27 (aplicação de tela do Power Apps para documentos contabilísticos). Responder em português de Portugal e tratar o aluno por tu, pelo nome, Ricardo.

## Regras fixas do projeto

- Autenticação própria, sem Microsoft Entra ID (regra do docente). A palavra-passe nunca fica na app nem no Dataverse: só o hash e o sal calculados pelo serviço de hash do App Service, em colunas protegidas.
- Fora do âmbito: Encodian (pago), Azure Function (sem `Microsoft.Storage` na subscrição de estudante), conector Aprovações (bloqueado no tenant).
- A chave do serviço de hash está só na definição `DAC_CHAVE_API` da aplicação web e na ligação do conector, nunca no repositório nem em documentos.
- A IA não entra com perfis nem escreve palavras-passe: quem entra e testa é o Ricardo. Dados de teste só se apagam com a confirmação dele. As definições da subscrição Azure e do tenant não se alteram sem o seu acordo.

## Dataverse

- Editor `doccontab`, prefixo `dcont`, opções a partir de 612 730 000. Solução `DocContab`. Nada de componentes do trabalho final na solução DAC2627, nem o contrário.
- O modelo está em `dataverse/schema.md` e é criado por `dataverse/modelo.js`. Uma coluna nova entra nos dois: primeiro na especificação, depois no script, que é idempotente e volta a correr.
- O Dataverse é a fonte de verdade do estado do documento. O caminho e o identificador do ficheiro no SharePoint são sempre os devolvidos pelo último movimento, nunca calculados à mão.
- A deteção de duplicados é a chave alternativa sobre o NIF do emitente e o ATCUD. Com o ATCUD vazio a unicidade não é verificada, de propósito.

## Escrita dos documentos

Parágrafos desenvolvidos, sem «;» no meio do texto, sem repetir ideias, tabelas só quando forem mesmo necessárias. Erros e incoerências encontrados nos documentos corrigem-se logo.
