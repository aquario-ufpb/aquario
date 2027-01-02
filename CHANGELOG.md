# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Grades e fluxogramas permitem buscar todos os cursos públicos do SIGAA por nome/campus e escolher currículos atuais ou históricos, sem cadastro local prévio. O código importado identifica automaticamente campi homônimos quando há uma única correspondência; estruturas e índices usam cache de 24 horas. Relações importadas preservam regras E/OU e dados ausentes ficam a verificar.
- O planejador busca automaticamente no SIGAA currículos ausentes no catálogo local pelo curso, campus e código exato, incluindo optativas do nível 0. A estrutura pública é compartilhada em cache por 24 horas e complementa os dados acadêmicos sem presumir requisitos ou equivalências ausentes.

### Changed
- **Edição do próprio perfil com SIGAA conectado**: `PATCH /api/usuarios/me` (lançada na 1.12.4) devolve 409 na troca de curso de quem tem o SIGAA conectado, porque ela continua exigindo a confirmação do próprio SIGAA.

### Fixed

- O onboarding aguarda as leituras iniciais de perfil e semestre e preserva o formulário aberto quando uma consulta SACI indisponível é atualizada após uma reconexão. A decisão é reavaliada ao mudar usuário, semestre ou centro.
- Consultas curriculares reutilizam catálogo, índices e relatórios sem caches aninhados ou revalidações duplicadas. Leituras em cache continuam disponíveis durante consultas lentas; há limite de quatro leituras externas por processo.
- Grades e planejador compartilham consultas, aguardam a identificação acadêmica inicial e cancelam buscas abandonadas. Trocar para a opção pública do próprio curso preserva status/requisitos; co-requisitos sem pré-requisito também aparecem no fluxograma.
- As contas descartáveis dos testes E2E usam senha aleatória por execução, sem senha fixa no código.
- A tela de sincronização SIGAA não afirma mais que as credenciais já foram removidas: elas ficam no formulário aberto para nova tentativa, sem serem salvas.
- Campos de senha exibidos com "Mostrar senha" voltam a ficar ocultos ao enviar o formulário, sem apagar o que foi digitado.
- A grade curricular espera o catálogo local antes de escolher o curso inicial, abrindo no curso do aluno mesmo quando o catálogo público chega primeiro.
- Falha ou fila cheia na consulta de campi homônimos não deixa mais rejeições sem tratamento no servidor.
- Quando o currículo importado não é encontrado, a grade oferece "Ver grade local"; sem código de currículo, o planejador não afirma que o SIGAA não tem a estrutura.
- A recomendação "Para avançar no curso" passa a seguir caminhos que cruzam optativas ocultas e disciplinas sem requisito registrado.
- Na análise de bloqueios, as atrasadas mostram cinco itens inicialmente, e o nome acessível de "Mostrar mais/menos" começa pelo texto visível.
- O onboarding espera a resposta da alocação antes de avançar, sem trocar a etapa que está sendo preenchida quando as turmas chegam.
- A seleção em lote da grade é mantida quando o salvamento é recusado ou falha.
- O aviso de conexão do SIGAA usa a duração de animação prevista (260 ms).

## [1.13.0] - 2026-11-22

### Added
- **Notificações push do app (opcionais)**: Novas rotas autenticadas `GET`/`PUT`/`DELETE /api/usuarios/me/push-dispositivos` registram o token Expo do aparelho com as categorias escolhidas (prazos, vagas, entidades — todas desligadas por padrão); o aparelho passa para a conta que entrar nele e some junto com a conta. Envio pelo Expo Push Service, em lotes, removendo tokens `DeviceNotRegistered`: vaga criada (categoria vagas), primeira publicação de projeto de entidade (entidades), seja pela criação já publicada, pelo `PATCH` de status ou por `/publish`, e cron diário `/api/internal/push/prazos` às 8h de Brasília com os eventos do calendário do dia seguinte (prazos, uma notificação por dia, reservada atomicamente para que uma segunda execução do cron não repita o envio, e expirando à meia-noite). Título e corpo são cortados em bytes para respeitar o limite de 4 KiB do Expo. O envio roda depois da resposta (`after`) e não afeta a criação. Requer as migrations `20261103000000_add_push_devices` e `20261122000000_add_push_envios` e o `CRON_SECRET` já usado pelo cron do SIGAA.
- Em Minhas Disciplinas e Meu Acadêmico, as turmas importadas do SIGAA exibem provas e atividades do portal. É possível exportar as datas de uma turma em ICS ou abrir um evento no Google Calendar. Requer a migration `20261119000000_add_sigaa_class_deadlines`.
- **Testes E2E com Playwright**: Suíte em `e2e/` que cria um estudante pela API real e exercita o painel de bloqueios do `/planejador` (classificação inicial, seleção, remoção e aviso de cadeira indisponível); `npm run test:e2e` e job `E2E` no CI.
- **Análise de bloqueios no planejador**: Novo card “Bloqueios” em `/planejador`. O estudante monta o conjunto S de cadeiras que pretende pagar agora (busca por nome/código, chips removíveis, “Usar grade gerada” com a primeira solução e “Limpar”) e vê as pendências em quatro grupos (disponíveis agora, liberadas depois, bloqueadas, a verificar), mais as cadeiras atrasadas por não pagar agora. Bloqueadas mostram o requisito que falta, quantas cadeiras dependem dela e a cadeia completa; cadeira de S indisponível recebe aviso e não conta para liberar outras; cadeira sem requisito registrado aparece como disponível com selo; optativas ficam recolhidas, exceto as liberadas por S ou envolvidas em atraso; códigos fora do currículo atual saem de S. Avisa quando o currículo do SIGAA diverge do cadastrado. Dispensas da coordenação existem só na função pura `analyzeBlocking`, sem UI.
- **Sala SACI para turmas importadas**: Cada turma SIGAA permite confirmar explicitamente uma turma/sala compatível na oferta publicada do centro. A escolha privada sobrevive ao reload, pode ser removida e é revalidada por código, horário, semestre e centro. Não cria matrícula manual nem altera o histórico; requer a migration `20261016000000_add_calendar_room_bindings`.
- **Planos pelo grafo de pré-requisitos**: No avançado, permite favorecer abertura de caminho no currículo ou uma disciplina alvo pesquisável. A classificação respeita prioridades manuais e requisitos atuais, considera dependências indiretas, E/OU e aprovações simuladas; opções mostram caminhos, pendências e pré-requisitos atendidos após aprovação. Regras incompletas/cíclicas não viram liberações garantidas. Cenários antigos recebem a estratégia equilibrada.
- **Cadastro local**: Seed mínimo `db:seed:registration`, repetível, para cadastrar campus, centros e cursos necessários à criação de conta.
- **Planejador de matrícula**: Nova página `/planejador` com consulta pública real da oferta SIGAA por curso/semestre, reservas para o curso, disponibilidade/bloqueios, prioridades, equivalentes, requisitos por currículo, personalizadas e comparação de até três grades em Web Worker. Inclui cenários privados com controle de versão e exportação da grade em imagem PNG. Requer a migration `20261014000000_add_enrollment_plans` para salvar cenários.
- **Calendário pessoal e matrícula extraordinária**: Cadastro manual de turma/horário/docente e lista de pendências para ofertas ausentes do SACI. Horários salvos continuam visíveis com sala a confirmar; escolhas SACI de turmas importadas exigem reconfirmação quando o ID da alocação muda.
- **Planejamento SIGAA e horários**: Documento técnico para integrar status, turmas e salas SIGAA/SACI ao calendário pessoal, com tabela e exportação recorrente.
- **Nudge de conexão SIGAA**: Depois do onboarding, contas autenticadas sem SIGAA veem um modal leve pedindo para conectar. "Deixar pra depois", o X e o clique fora gravam o dismiss por usuário.
- **Import de entidade única em produção**: Novo workflow manual `Import Entidade (Production, create-only)` e script `scripts/import-entidade.ts`, que criam **uma** entidade no banco de produção a partir do seu JSON no submódulo `aquario-entidades`, só se ela ainda não existir. Nunca altera nem apaga nada e roda em dry run por padrão. Substitui o `npm run db:import-prod` para esse caso, já que ele sobrescreve todas as entidades (apagando edições feitas em produção) e reconstrói os currículos.

### Changed
- **Grafo de pré-requisitos compartilhado**: O plano de progresso passa a calcular dependências pelo módulo `requirement-graph`, também usado pela análise de bloqueios, e o requisito restante (`remainingRequirement`) vira utilitário compartilhado com o impacto da disciplina. Sem mudança de comportamento do solver.
- **Status acadêmicos na grade curricular**: Concluídas e cursando combinam marcações manuais e snapshot SIGAA usando a mesma precedência de Dados acadêmicos, com associação por código exato aos IDs locais. Status pendente importado prevalece sobre marcação manual antiga; status desconhecido preserva a marcação manual; outras grades não recebem os status do aluno. A página informa erro de consulta, diferença de currículo e disciplinas importadas ausentes da grade exibida.
- **Turmas SIGAA no calendário pessoal**: A lista de disciplinas cursando e a grade semanal passam a incluir turmas da importação acadêmica, mesmo sem registros manuais. Projeção somente de leitura, restrita ao semestre, sem duplicar códigos locais; componentes cursando sem horários aparecem como pendências e preservam horários manuais para o mesmo código. Salas SIGAA são identificadas e permanecem a confirmar; SACI complementa uma associação explícita com código, semestre e horário compatíveis, inclusive para turmas importadas sem matrícula manual.
- **Curso inicial da grade**: Aguarda autenticação e carregamento do perfil antes de selecionar o curso do aluno, preservando escolhas manuais feitas durante a consulta. Visitantes continuam vendo o primeiro curso disponível.
- **Descoberta do planejador**: Identificação “Novo” nos menus desktop/celular e no cartão da página de recursos, ao final das respectivas listas.
- **Navegação das grades curriculares**: Nova visão responsiva por períodos, busca por nome/código e filtro de período. Visão por período como alternativa à direita do mapa, com todas as disciplinas visíveis, status/carga e sem limite de itens por período. Mapa padrão ajustável à largura, sem limite de altura na página; coluna 0 com expansão das listas longas. Exportação preserva a grade completa, filtros não removem seleções e troca de curso reinicia a seleção. Corrigida hidratação da transição de páginas para quem prefere movimento reduzido.
- **Revisão visual do planejador**: Oferta e filtros reunidos, navegação direta por seção, limites separados da disponibilidade e comparação compacta de três grades. Ações de fixação/imagem junto ao calendário, busca de prioridades com limpeza, validação visível de mínimos/máximos e barra de cálculo adaptada ao celular e à área segura. Cores das aulas com contraste AA também no PNG; rolagem respeita movimento reduzido.
- **Dependências no balão da aula**: Exibe pré-requisitos com nomes/códigos e disciplinas diretamente dependentes, separando liberação após aprovação das que ainda exigem outras cadeiras. Respeita regras E/OU, concluídas e aprovações simuladas; não exibe seções vazias.
- **Cabeçalhos de disponibilidade**: Dias SIGAA repetidos em manhã, tarde e noite; clicar no dia alterna todos os horários apenas daquele dia/turno, mantendo os atalhos de turno inteiro e a edição individual.
- **Cache público de ofertas SIGAA**: Oferta por curso/semestre persiste por duas horas no PostgreSQL e é reutilizada entre acessos e processos. Uma consulta em lote recupera os cursos já armazenados; apenas faltantes vão ao SIGAA. Mostra data de observação e atualização manual, sem persistir histórico ou preferências no cache. Requer a migration `20261015000000_add_public_sigaa_offering_cache`.
- **Resultados mais objetivos**: Removida a seção “Por que esta combinação?”, que repetia turma/reserva; mantidas explicações do plano de progresso, condições pendentes e motivos de exclusão.
- **Recalcular escolhas do planejador**: Fixar/excluir/desfixar preserva a grade anterior e oferece recalcular no popover e no resultado. Cálculo em andamento mantém o resultado visível. Exigências e fixações que bloqueiam a busca aparecem com nome/código/turma e ações locais para retirar exigência ou desfixar.
- **Explicações do planejador**: Uma única seção de motivos reúne turmas filtradas e disciplinas fora da combinação selecionada, sem repetir o motivo genérico quando há uma causa específica. Pré-requisitos são agrupados e mostram nomes conhecidos com códigos, preservando condições E/OU.
- **Busca ampliada do planejador**: Ampliação explícita para códigos ainda sem oferta, em até quatro cursos por busca e 12 consultas por sessão. Reutiliza cache e preserva cálculos parciais, com aviso para recalcular quando chegam ofertas; falhas individuais não apagam os dados carregados.
- **Planejador compacto**: Modos simplificado e avançado preservam os ajustes; disponibilidade por horário em ambos os modos, com grade compacta, seções de manhã/tarde/noite e ações por turno no cabeçalho, atalhos para reservas/alternativas e ações de fixar/excluir turma em popover ancorado à aula clicada, com fechamento por Escape ou clique fora. Motivos agrupados incluem nomes e códigos; cards preenchem a duração da aula. Exportação do planejador somente em PNG; removidos os controles JSON/ICS/Google Agenda da página.
- **Busca e restrições do planejador**: Consulta automática da oferta do curso selecionado, com ampliação explícita para códigos e equivalentes ainda sem oferta. Separa oferta do curso e reserva; permite excluir optativas e evita optativas redundantes. Cargas escolhidas pelo usuário passam a valer na simulação, com avisos sobre divergências da referência institucional, sem imposição oculta da carga mínima SIGAA.
- **Aprovações simuladas**: Disciplinas atuais passam a sair das sugestões e prioridades durante a simulação; os pré-requisitos continuam liberados com indicação condicional, sem alterar o histórico ou as escolhas salvas.
- **Oferta automática no planejador**: Identificação ou troca de curso/semestre carrega as turmas sem botão de busca, com cancelamento de requisições antigas, cache persistente de duas horas e tentativa manual em caso de falha.
- **Controles do planejador**: Semestre selecionável pelo calendário acadêmico e opção “Mostrar menos” para recolher a lista de disciplinas sem remover prioridades.
- **Currículo SIGAA no planejador**: Normaliza rótulos como `492016 - 2016.2` para consultar e comparar o código exato do catálogo; catálogo ausente é apresentado separadamente de falhas no histórico importado.
- **Prioridades do planejador**: Disciplinas de nível 0 ficam ocultas inicialmente e podem ser exibidas por um filtro; prioridades escolhidas explicitamente continuam visíveis.
- **Usabilidade do planejador**: Ações por ícones dentro dos turnos da tabela, escolha de curso com busca, horários e prioridades lado a lado no desktop, comparação mais compacta e ação de calcular com resumo das escolhas.
- Planejador: curso identificado pelo SIGAA/perfil quando há correspondência única; disponibilidade visual com dias SIGAA 2–7 e blocos M/T/N agrupados, com atalhos por turno, em uma única grade, prioridades ordenáveis por arrastar e teclado, meta inicial de 180h substituída pelos limites importados e opções avançadas recolhidas.
- **Grade semanal**: Calendário em largura total, alternância entre semana e lista, faixa de horários reduzida às aulas, sábado quando necessário e buscas sem caixas internas de rolagem.
- **Critérios do planejador**: Comparação por prioridades, progresso, reservas, carga, dias e janelas, sem edição de local/coordenadas ou critérios de deslocamento. Cenários antigos ignoram esses critérios e continuam disponíveis.
- **Consultas públicas de oferta**: Limite distribuído de 40 requisições por minuto por IP, três atualizações forçadas por minuto por usuário autenticado e fila de duas consultas ativas com oito em espera. Refresh anônimo mantém o cache; saturação retorna 429. Requer a migration `20261017000000_add_public_offering_request_limit`.
- **SACI/PAAS**: Consulta externa com cancelamento por timeout e conferência do centro/publicação; backup local não é reutilizado para outro centro. Parser de horários aceita múltiplos blocos e o sufixo de vigência SIGAA, preservando a rejeição de tokens desconhecidos e horários parcialmente inválidos.

### Fixed
- **Recomendação para avançar no curso**: Compara dependências diretas e indiretas ainda pendentes, priorizando obrigatórias e contando cada disciplina uma vez. Separa alcance potencial de liberação imediata, desconsidera caminhos já atendidos e requisitos desconhecidos/cíclicos, sem reordenar prioridades manuais.
- **Ações na grade com dados SIGAA**: Status importados identificam sua origem no detalhe e direcionam à atualização acadêmica, sem oferecer remoção manual sem efeito. Ações em lote informam quando o SIGAA determina o status, evitando confirmação falsa de salvamento.
- **Nova tentativa de conexão SIGAA**: Campos e consentimento permanecem somente no formulário aberto após falhas, sem persistência no navegador. Nova tentativa reautentica; sucesso, cancelamento e saída limpam as credenciais, inclusive em ações sensíveis.
- **Falha de autenticação SIGAA**: A mensagem informa que CAPTCHA ou outra verificação também podem impedir o login, sem atribuir toda rejeição a usuário ou senha incorretos.
- **Carga do planejador e SACI**: Ofertas já em cache não disputam a fila do SIGAA; alunos autenticados compartilham consultas, mas têm orçamento individual mesmo na rede da universidade. Onboarding só consulta alocações para a etapa pendente e reconhece o semestre na descrição publicada do SACI. Listas de bloqueios podem ser expandidas/recolhidas; diálogo de conexão mantém associações acessíveis de título/descrição.
- **Validação e dependências**: Suítes com banco descartável executam sem disputa de limpeza. Next.js/eslint-config-next atualizados para 15.5.31 e correções compatíveis de cross-spawn/DOMPurify no lockfile.
- **Projetos criados já publicados**: `POST /api/projetos` com status `PUBLICADO` passa a gravar `publicadoEm`, como o `PATCH` e o `/publish` já faziam.
- O planejador verifica os pré-requisitos da cadeira selecionada mesmo quando ela vale como equivalente. A contagem de dependentes e a identificação de ciclos consideram apenas os requisitos que ainda faltam após aprovações e dispensas.
- **Setup local com Docker Compose v2**: `npm run setup` usa `docker compose` ou `docker-compose`, o que existir, e, quando o banco não sobe, o setup avisa, para antes das migrations e sai com código diferente de zero em vez de anunciar sucesso. Mantém a chave `version` do `docker-compose.yml`, necessária ao Compose v1. Alinha o Node.js 22 na documentação (`.nvmrc`) e atualiza `.claude/CLAUDE.md` e `.cursor/rules.md`, que citavam `createApiHandler` e módulos que não existem.
- **Atualização de alternativas no planejador**: Consulta explícita informa ofertas omitidas no limite de turmas; atualização substitui reservas dos códigos consultados e mantém o cache da tela atualizado. Repetir uma busca preserva seus códigos e modo de atualização; carregar cenário cancela buscas pendentes.
- **Busca do planejador**: Falhas de lotes do cache preservam resultados parciais e permitem repetir somente os lotes afetados. Cursos já em cache não gastam saldo; o painel informa o orçamento e explica quando não há portais novos. Cenários salvos preservam suas turmas; a carga automática até 1500 turmas prioriza códigos ainda sem oferta e informa omissões. Exclusões explícitas deixam de entrar na consulta, e o seletor adicional de cursos é montado somente ao abrir seu painel.
- **Oferta de optativas no planejador**: Recupera automaticamente ofertas públicas já em cache para todas as disciplinas pendentes, incluindo optativas do nível 0, sem consultar portais adicionais do SIGAA. Permite escolher um curso para buscar turmas alternativas e mostra a cobertura das optativas. Catálogos com mais de 200 cursos são consultados em lotes de cache compatíveis com o limite da API; a busca ampla reserva o orçamento para cursos ausentes do cache.
- **Escolhas de sala**: Dados SACI inválidos são recusados antes da escrita; registros inválidos não impedem carregar as demais escolhas. Preferências de cursos anteriores deixam de consumir a cota do curso atual.
- **CI**: Workflow de qualidade alinhado ao Node 22 já usado no guia e nos outros workflows; suíte de integração habilita os testes de persistência do planejador e das escolhas de sala.
- **Elegibilidade de equivalentes**: Requisitos, correquisitos e carga da oferta equivalente são verificados; dados ausentes não viram aprovação garantida.
- **Limite da busca**: O teto de disciplinas incide após filtros e identificação das opções viáveis, evitando bloquear currículos grandes com poucas ofertas aproveitáveis.
- **Simulação e cenários**: Correquisitos atendidos por aprovação simulada tornam a combinação condicional. Operações de salvar/carregar/excluir cenários são mutuamente bloqueadas para preservar a identidade do rascunho.
- **Aulas aos domingos**: Grades semanal/mobile e conflitos incluem domingo quando há aula, sem omitir encontros aceitos pelo parser.

## [1.12.4] - 2026-12-26

### Added
- **Edição do próprio perfil (API)**: Nova rota autenticada `PATCH /api/usuarios/me` para corrigir o nome ou trocar de curso, usada pelo app. O centro acompanha o curso, o slug e as disciplinas marcadas são mantidos, e a troca de curso vai para o audit log.

Hotfix a partir da v1.12.3: leva à produção só a edição do próprio perfil. Não inclui o que ainda não foi lançado na `main`.

## [1.12.3] - 2026-11-22

### Added
- **Autoexclusão de conta (`DELETE /api/usuarios/me`)**: O usuário exclui a própria conta (LGPD e política de exclusão de conta da Google Play, usada pelo app). Numa transação, apaga os projetos em que é o único autor, passa o autor principal dos compartilhados para a entidade (ou outro autor) e remove a conta; vínculos, disciplinas e sessões vão em cascata. Imagens órfãs são apagadas depois da resposta, e o audit log registra a exclusão sem dados pessoais. Administradores da plataforma recebem 403. Documentado no OpenAPI. Requer a migration `20261122100000_account_self_deletion`.
- **Páginas `/privacidade` e `/excluir-conta`**: Política de privacidade do site e do app e instruções públicas de exclusão de conta (pelo app ou por e-mail), exigidas pelo Play Console. Incluídas no sitemap.

### Fixed
- **Exclusão de usuário com vínculo em entidade**: `MembroEntidade` impedia apagar a conta (`RESTRICT`), então a exclusão por admin falhava com 500 para quem era membro de alguma entidade. Agora os vínculos são apagados junto (`CASCADE`).
- **Vagas de quem excluiu a conta**: deixam de ser apagadas em cascata; ficam na entidade (`criadoPorUsuarioId` vira opcional, `SET NULL`) e a API mostra a entidade como publicadora.

Hotfix a partir da v1.12.2: leva à produção só a exclusão de conta e as páginas de privacidade, exigidas para publicar o app na Google Play. Não inclui o que ainda não foi lançado na `main`.


## [1.12.2] - 2026-10-02

### Added
- **Entidades – SAIL Lab**: Novo laboratório do Centro de Informática, o SAIL Lab (Social Artificial Intelligence Lab), dedicado à aplicação de IA em domínios de alto impacto social (Educação, Saúde e Governo). Descrição, Instagram e logo vêm da página oficial de laboratórios do CI. Sem e-mail de contato, já que o laboratório não divulga nenhum.

### Changed
- **Deploy de produção**: O workflow `Production Release` passou a fazer checkout da tag da release em vez da `main`, permitindo releases de hotfix a partir de uma branch `release/*` sem levar junto o que ainda não foi lançado na `main`. O PR automático do badge de versão continua sendo montado a partir da `main`, num worktree separado.

## [1.12.1] - 2026-08-27

### Fixed
- **Abrangência do planejador**: O filtro de oferta/reservas não interrompe mais o carregamento de turmas de outros cursos para disciplinas pendentes e equivalentes do currículo; filtrar combinações e buscar ofertas são operações independentes.
- **Segurança – vazamento de e-mail e hash de senha via endpoint público de entidades**: `GET /api/entidades/slug/[slug]` (público, sem autenticação) retornava o resultado bruto do repositório, que inclui a linha completa de `Usuario` de cada membro via Prisma `include` — expondo `email` e `senhaHash` (bcrypt) de qualquer membro de qualquer entidade para qualquer pessoa. Nenhum componente do frontend lia esses campos. Adicionado `formatPublicEntidadeResponse()`, que reduz o `usuario` de cada membro apenas aos campos realmente renderizados pela página da entidade, mesmo padrão do `formatPublicUserResponse()` já usado desde o hardening do #235.

## [1.12.0] - 2026-08-27

### Added
- **Onboarding assistido pelo SIGAA**: Novas contas podem importar um snapshot no primeiro passo, revisar sugestões preselecionadas de disciplinas concluídas e cursando e manter todo o fluxo manual ao ignorar a integração. A landing, os menus e Recursos também apresentam o status da conexão e o MCP aberto do projeto sigaa-for-ai-agents.
- **Substituição segura de curso pelo SIGAA.** Divergências reconhecidas agora geram uma proposta curta e idempotente sem alterar perfil ou snapshot. Uma rota separada exige novas credenciais, reautenticação vinculada à proposta e confirmação irreversível antes de trocar curso e centro e instalar o snapshot em uma única transação.
- **Sincronização privada SIGAA V1**: Novas rotas privadas reservam tentativas idempotentes antes da rede, usam credenciais efêmeras em uma única chamada sem retry, instalam apenas o snapshot do lease atual e persistem somente códigos de falha seguros. Leitura, desconexão e exclusão derivam o dono da sessão; desconectar preserva o snapshot e excluir remove apenas os dados importados.
- **Experiência SIGAA V1**: Contas autenticadas ganharam card privado no perfil, consentimento, reautenticação, sincronização sem retry de credenciais, leitura acadêmica, desconexão e exclusão separadas. A projeção efetiva preserva fontes manuais, mantém componentes SIGAA sem catálogo visíveis e dá precedência ao SIGAA somente na apresentação. Um cron diário remove tentativas vencidas, previews falham fechados sem conector e staging elimina dados SIGAA herdados antes do acesso.
- **Reautenticação SIGAA V1**: Novo endpoint autenticado para confirmar a senha do Aquário e emitir uma prova HS256 isolada, de uso específico e validade de 15 minutos. A operação aplica limite distribuído antes do bcrypt, nunca persiste nem repete a senha no cliente e usa configuração server-only com allowlist explícita para o conector.
- **Persistência SIGAA V1**: Novo agregado transacional com conexão por usuário, snapshot acadêmico JSON validado, tentativas idempotentes com lease por geração, proveniência da matrícula, limite distribuído por operação e retenção segura. A suíte agora aplica as migrações versionadas, testa as invariantes e prova a reversão exata do write-set SIGAA sem alterar identidades preexistentes em PostgreSQL descartável.
- **Grade curricular – seleção em lote por período**: No modo seleção, o cabeçalho de cada período vira um botão que marca de uma vez todas as obrigatórias daquele período e, num segundo clique, as tira da seleção (tooltip "Marcar/Desmarcar todas as obrigatórias" no desktop, botão equivalente na lista mobile). Vale tanto para `/grades-curriculares` quanto para os passos "Disciplinas Concluídas" e "Cursando" do onboarding.
- **Admin Audit Logs**: Nova tabela `AuditLog`, API interna `GET /api/admin/audit-logs` e tela `/admin/audit-logs` para `MASTER_ADMIN` acompanhar ações administrativas sensíveis. Mutações administrativas de usuários agora registram criação/mescla de facade, alteração de role, edição de centro/curso/slug e deleção.

### Changed
- **Confirmação acadêmica no onboarding**: O snapshot SIGAA apenas sugere correspondências únicas da grade. Período, turmas, conflitos e itens não reconhecidos continuam manuais, e nenhuma disciplina é persistida antes da confirmação do usuário.
- **Experiência e privacidade SIGAA**: Dados acadêmicos agora são a primeira aba privada do perfil próprio, com resumo ou conexão orientada e créditos ao projeto de PucaVaz e ao conector do Aquário. A sincronização oculta as credenciais e comunica as etapas reais da espera. O painel destaca CRA e progresso, compacta turmas e organiza notas, estatísticas e componentes em filtros e seções recolhíveis. Disciplinas manuais continuam preservadas, eventos analíticos usam apenas propriedades limitadas e todas as superfícies seguem bloqueadas em autocaptura e replay.
- **Integração SIGAA**: Botão de conexão agora usa o ícone SIGAA em SVG vetorial leve.
- **Perfis públicos**: `/usuarios/[slug]`, `/entidade/[slug]` e `/projetos/[id]` agora deduplicam leituras server-side entre metadata e página; perfis de usuário e entidade também hidratam o React Query com `initialData`.
- **Onboarding**: O modal agora usa altura dinâmica com safe areas e rolagem contida; o fluxo móvel ganhou alvos de toque de 44 px, foco e estados acessíveis, animações reduzidas e uma lista curricular vertical sem rolagem horizontal aninhada.

### Removed
- **Copa do Mundo 2026**: Removida a página `/copa-do-mundo` e todo o código relacionado — dataset compartilhado (`src/lib/shared/copa/`), componentes (`src/components/pages/copa/`), ilustração `worldcup` da landing, entradas no dropdown "Recursos" da navbar e no hub `/recursos`, snapshot `content/copa-resultados/`, script `scripts/update-copa-results.ts`, a action `Update Copa Results`, a variável `FOOTBALL_DATA_API_KEY` e o host de imagens `flagcdn.com`.

### Fixed
- **Espera da sincronização SIGAA**: O diálogo permanece aberto durante reautenticação, sincronização e recarga local, sem saída antecipada por botão, X, Escape ou interação externa. As credenciais são removidas e não são salvas; após falha ou timeout, fechar e tentar novamente volta a funcionar.
- **Confirmação de grade após troca de curso**: O curso esperado e a grade ativa agora são validados sob bloqueio na mesma transação que salva disciplinas. Se apenas a atualização local falhar após uma sincronização concluída, o fluxo recarrega os dados sem pedir credenciais ou repetir a troca irreversível.
- **Restauração de sessão nas rotas de autenticação**: O login agora oculta o formulário enquanto restaura a sessão, redireciona sessões autenticadas com substituição de histórico e impede que o onboarding global seja montado sobre páginas de autenticação.
- **Isolamento dos testes PostgreSQL do SIGAA**: A suíte destrutiva do repositório agora recusa execução sem uma URL PostgreSQL de loopback apontando para `aquario_sigaa_test` ou uma variante com sufixo, antes de qualquer `TRUNCATE`.
- **Fluxo acadêmico SIGAA**: Estados de conexão e eventos do PostHog agora são derivados uma única vez, confirmações expiradas não podem ser enviadas e recebem uma saída segura. A leitura acadêmica ganhou notas em cards no mobile, período zero consistente e preservação do nome de disciplinas manuais de cursos anteriores. O gate PostgreSQL também reverte e reaplica, em ordem explícita, as duas migrações SIGAA do stack.
- **Acesso amplo ao SIGAA**: A integração deixou de exigir permissão beta e agora está disponível para toda conta autenticada, mantendo isolamento por dono, reautenticação, provas temporárias e limites de tentativa. A landing ganhou um destaque leve antes dos projetos, os menus carregam o estado ao abrir a página e oferecem conexão direta sem exibir estados transitórios como texto.
- **Conector SIGAA local**: A configuração e o cliente HTTP agora compartilham a mesma política explícita de loopback para `localhost`, `127.0.0.1` e `::1` em desenvolvimento.
- **Isolamento do cache privado**: Queries do usuário atual, onboarding, membresias e disciplinas agora incluem o ID da identidade autenticada e são removidas no logout ou na troca de conta. Respostas e renovações de token de uma sessão anterior também deixam de alterar a sessão ativa.
- **Grade curricular – ações de salvar sem efeito**: O menu de salvar deixou de oferecer "Marcar como Concluídas" quando toda a seleção já está concluída e "Marcar como Cursando" quando toda a seleção já está cursando. Sobrando uma única ação, ela vira botão direto em vez de dropdown de um item só.
- **Grade curricular – seleção em lote rebaixava concluídas**: No passo "Cursando" do onboarding, onde a única ação possível remove o registro de disciplina concluída antes de vincular ao semestre, o atalho por período deixou de arrastar as cadeiras já concluídas para a seleção. Períodos sem obrigatória elegível não exibem mais o atalho.
- **Grade curricular – transição de concluída para cursando**: "Marcar como Cursando" voltou a aparecer para seleções compostas só por disciplinas concluídas, caso de quem vai pagar a cadeira de novo. Antes a ação era escondida e exigia desmarcar e salvar duas vezes.
- **Grade curricular – acessibilidade da lista mobile**: Os botões de seleção em lote da lista por período passaram a expor o período no nome acessível ("Marcar obrigatórias do 1º período"), em vez de repetir o mesmo rótulo em todos os períodos.
- **Permissões de entidade**: Rotas de edição de entidades, cargos e membros agora validam apenas membresias ADMIN ativas, impedindo que admins históricos mantenham permissões.
- **Privacidade de usuários**: Endpoints públicos/de busca de usuários retornam um DTO sanitizado sem email, papel de plataforma, status de verificação ou permissões.
- **Cadastro em produção**: Produção sem serviço de email configurado passa a bloquear cadastro em vez de auto-verificar usuários.
- **Cadastro em produção**: Log de bloqueio por email indisponível não registra mais o email completo do usuário.
- **Fotos de perfil**: Upload, atualização e remoção de foto só apagam o blob antigo depois que o banco deixa de referenciá-lo.
- **Build com migrações**: `scripts/build-with-migrations.js` agora falha o build quando `prisma migrate deploy` falha.
- **Imagens de entidades em produção**: Logos de entidades servidas por `/api/content-images` (lidas do submódulo `content/aquario-entidades` em tempo de execução) não apareciam em produção porque o Next.js não conseguia rastrear estaticamente o caminho dinâmico do arquivo e excluía os assets do bundle da função serverless. Adicionado `outputFileTracingIncludes` em `next.config.mjs` para incluir `content/**/*` explicitamente. Todos os usos de `next/image` para fotos de entidade/usuário (card de projeto, grupos/laboratórios da home, busca, seletores de coautor/entidade em projetos e vagas, membros de entidade, vínculos e timeline do perfil) passaram a usar `unoptimized`, já que são ícones pequenos e não precisam passar pelo otimizador de imagens da Vercel.
- **Dependências**: Atualizadas versões de Scalar API Reference, PostHog e Vitest para remover vulnerabilidades críticas/altas reportadas pelo `npm audit`.
- **Fotos de capa de projeto**: Duas causas distintas corrigidas. (1) A capa não usava `unoptimized` no `next/image`, diferente dos avatares/logos já corrigidos no PR #245 — sujeita à mesma falha transitória do otimizador de imagens da Vercel ao buscar um blob recém-enviado, sem fallback visível quando falha (a foto simplesmente não aparecia). (2) O botão de salvar em `/projetos/novo` e `/projetos/[id]/editar` não esperava o upload da capa terminar antes de permitir salvar, podendo gravar o projeto com `urlImagem: null` mesmo com uma foto selecionada (aparecia o ícone padrão do Aquário no lugar).

## [1.11.1] - 2026-07-06

### Fixed
- **Copa do Mundo 2026 – horário do Jogo 94 (EUA x Bélgica)**: Estava cadastrado às 18h no horário de Brasília; o horário oficial da FIFA é 20h ET / 17h PT em 06/07, equivalente a 21h em Brasília. Sede (Lumen Field, Seattle) já estava correta.

## [1.11.0] - 2026-07-04

### Changed
- **Copa do Mundo 2026 – resultados em tempo real sem precisar de release**: `/copa-do-mundo` passou a buscar `content/copa-resultados/results.json` diretamente do branch `main` em tempo de requisição, via ISR do Next.js (revalidação a cada 5 minutos), em vez de depender do snapshot embutido no build. A partir de agora, um placar registrado pela action `Update Copa Results` (a cada 2h) chega ao site ao vivo sozinho, em poucos minutos — sem precisar publicar uma release manual, como vínhamos fazendo repetidamente ao longo da Rodada de 32.

## [1.10.5] - 2026-07-04

### Fixed
- **Copa do Mundo 2026 – release para publicar o placar correto dos pênaltis**: Publicada para que a produção reflita os resultados já reprocessados (Alemanha x Paraguai, Países Baixos x Marrocos, Austrália x Egito) após a correção do #222 — os dados antigos, gravados antes da correção, permaneciam com o placar somado até serem buscados novamente pela action `Update Copa Results`.

## [1.10.4] - 2026-07-04

### Fixed
- **Copa do Mundo 2026 – placar de pênaltis exibido incorretamente**: Partidas de mata-mata decididas nos pênaltis mostravam um placar inflado e sem sentido (ex.: "4 – 5") porque a API da football-data.org soma tempo normal + prorrogação + pênaltis em `fullTime` quando a partida vai a pênaltis. Corrigido para subtrair os gols dos pênaltis e recuperar o placar real da partida; o resultado dos pênaltis agora é armazenado separadamente e exibido como "pên. X – Y" abaixo do placar.
- **Copa do Mundo 2026 – chaveamento das oitavas trocado**: Jogo 95 e Jogo 96 referenciavam os vencedores errados da Rodada de 32, trocados entre si (Jogo 95 mostrava Argentina x Colômbia em vez de Argentina x Egito; Jogo 96 mostrava Suíça x Egito em vez de Suíça x Colômbia). Erro de transcrição nos dados estáticos do chaveamento, não na lógica de resolução. Adicionado teste que garante que cada uma das 16 partidas da Rodada de 32 é referenciada exatamente uma vez nas oitavas.

## [1.10.3] - 2026-07-04

### Fixed
- **Copa do Mundo 2026 – atualização automática de resultados no mata-mata**: A action `Update Copa Results` (a cada 2h) buscava resultados a partir dos dados brutos de `COPA_MATCHES`, onde `homeId`/`awayId` do mata-mata são sempre `null` por design — toda partida de mata-mata era ignorada silenciosamente, e nenhum placar da fase eliminatória era buscado automaticamente. Corrigido para resolver os participantes via `resolveMatchParticipants` antes da busca. Também passamos a armazenar o vencedor de cada partida (`winner: "home" | "away"`) capturado direto da API — necessário porque o placar sozinho não indica quem avança quando a partida vai para os pênaltis. `resolveMatchParticipants` agora resolve o chaveamento inteiro em uma única passada (grupos → 32-avos → oitavas → quartas → semis → terceiro → final), interpretando labels "Vencedor Jogo N" / "Perdedor Jogo N" a partir do resultado já registrado da partida referenciada.
- **Copa do Mundo 2026 – release para publicar os placares da Rodada de 32**: Publicada para que a produção (que lê `content/copa-resultados/results.json` em build-time) reflita os placares da Rodada de 32 já registrados desde a última release.

## [1.10.2] - 2026-07-03

### Fixed
- **Copa do Mundo 2026 – pareamento dos terceiros colocados**: O algoritmo de backtracking com heurística de menor número de candidatos (most-constrained-variable) encontrava *um* pareamento válido entre os 8 melhores terceiros colocados e os slots do mata-mata, mas nem sempre o mesmo definido pela FIFA — havia 22 pareamentos válidos possíveis para a combinação atual de grupos classificados, e nenhuma heurística genérica de CSP consegue preferir o oficial. Substituído por uma tabela explícita com o pareamento correto verificado (Alemanha x Paraguai, França x Suécia, Bélgica x Senegal, Suíça x Argélia, entre outros), com fallback defensivo caso a combinação de grupos classificados mude. Adicionado teste de regressão travando os 8 pareamentos corretos.

## [1.10.1] - 2026-07-03

### Fixed
- **Copa do Mundo 2026 – terceiros colocados no mata-mata**: Corrigida a atribuição dos 8 melhores terceiros colocados aos slots do chaveamento. O algoritmo anterior resolvia cada slot independentemente, causando a mesma seleção (ex: Equador) ser atribuída a vários jogos. O novo algoritmo usa backtracking com exclusão mútua, garantindo que cada terceiro colocado vá para exatamente um jogo — em conformidade com a tabela da FIFA.

## [1.10.0] - 2026-07-02

### Added
- **Copa do Mundo 2026 – resultados ao vivo**: Match cards agora exibem placar e status ("ao vivo" / "encerrado"); o botão "Google Agenda" é ocultado em jogos encerrados. Novo módulo `results.ts` carrega os placares de `content/copa-resultados/results.json` em build-time via `withResult`. Script `scripts/update-copa-results.ts` busca resultados na football-data.org e atualiza o JSON; GitHub Action `.github/workflows/update-copa-results.yml` executa automaticamente a cada 2 horas durante o torneio.
- **NavBar**: Sliding pill indicator behind the active route (`Sobre`, `Recursos`, `Entidades`, `Projetos`). Animates between items as the route changes using a Framer Motion `layoutId` shared element.
- **NavBar / Recursos dropdown**: Hover/focus highlight that slides between dropdown items as the cursor moves, instead of an instant background swap.
- **FilterBar**: Active filter pill now slides between options with a spring transition.
- **Page transitions**: Routes fade and slide up on navigation via a new `PageTransition` wrapper in the app template. Respects `prefers-reduced-motion`.
- **Pagination**: Current page number crossfades vertically when changing pages; counter uses tabular numbers to avoid layout shift.

### Fixed
- **Copa do Mundo 2026 – chaveamento de mata-mata**: Times dos jogos da Rodada de 32 agora são resolvidos dinamicamente a partir da classificação final dos grupos. Novo módulo `standings.ts` calcula pontos, saldo de gols e gols marcados para cada grupo e identifica os 8 melhores terceiros colocados; `resolveMatchParticipants()` traduz labels como "1º Grupo A" e "3º A/B/C/D/F" para os IDs reais dos times, eliminando o "?" nos match cards do mata-mata.
- **Lint**: Replaced `as any` casts in `register.test.ts` with `as unknown as RegisterDependencies[…]` indexed-access types.
- **Lint**: Added missing `isInsideSemester` dependency to `useMemo` in `use-onboarding.ts`.
- **Lint**: Stabilized `today` Date construction in `periodo-picker.tsx` with its own `useMemo(() => new Date(), [])`.
- **Lint**: Replaced non-null assertion in `vagas.test.ts` with an explicit `if (result === null)` guard.
- **Lint**: Suppressed `@next/next/no-img-element` in `novo-vaga-page.integration.test.tsx` test fixture via inline ESLint comment.

## [1.9.0] - 2026-06-11

### Added
- **Copa do Mundo 2026**: New `/copa-do-mundo` page with the complete FIFA World Cup 2026 schedule — all 104 matches (group stage + knockouts), the 12 groups with country flags (via flagcdn), kickoff times in Brasília time, stage/team filters, an "upcoming matches" highlight, and a one-click "add to Google Agenda" button per match. Shared dataset lives in `src/lib/shared/copa/` (teams, matches, utils). The page is surfaced on the home tools menu (navbar "Recursos" dropdown), the landing features grid (new `worldcup` illustration), and the `/recursos` hub.
- **Academic Import**: SIGAA "Atestado de Matrícula" text parser (`src/lib/server/services/academic-import/`) that detects the document and normalizes its enrolled components (código, período, nome, docente, turma, horário, tipo, status). Detection requires the real "Atestado de Matrícula" title plus a SIGAA marker so it cannot mis-claim a Histórico Escolar; the código anchor is constrained to real SIGAA shapes and the schedule-table cutoff is line-anchored; components with no resolvable período fall back to the document-level período rather than being dropped.
- **Academic Import**: PDF import endpoint `POST /api/usuarios/me/disciplinas/import` (authenticated) that accepts an "Atestado de Matrícula" PDF upload and returns a non-persisted preview of enrolled components matched against the Disciplina catalog (`{ documento, matched, unknownCodigos }`). Includes a row-reconstructing pdf-parse extractor (`pdf-text-extractor.ts`) that groups text items by baseline y and reorders them left→right so docentes/horários stay attached to their códigos, the file parsed in-memory and never stored. New error codes: `EMPTY_PDF`, `FILE_TOO_LARGE`, `INVALID_FILE_TYPE`, `UNSUPPORTED_DOCUMENT`.

### Removed
- **Dead code cleanup (medium confidence)**: Pruned module-level exports flagged by `knip`/`ts-prune` as having no external consumers. Pure dead symbols were deleted; functions still used internally lost only the `export` keyword.
  - Hooks/functions with zero callers: `useEventos`, `useUpdateDisciplinasConcluidas`, `useSaveDisciplinasSemestre`, `useEntidadesByTipo`, `useUploadProjetoImage`, `useCreateProjeto`, `useCentros` re-export from `use-admin-centros`, `resetContainer`, `validateFloorData`, `formatProfessorsForDetails`, `decodeToken`, `formatProjetoTipo`, `parseSemester`, `waitForCondition`, `findSubSecaoBySlug`, plus the duplicate default export of `GuideIndex`.
  - Constants/types with zero callers: `ENTIDADE_VAGA_SHORT_LABELS`, `isValidEntidadeVagaType`, `APP_URL` (client duplicate), `POSTHOG_HOST`, `ANALYTICS_ENABLED`, `DATABASE_URL` constant, server-local `IS_DEV`, `validateServerEnv`, `ProjetoAutorInput`, `ListProjetosInput`, `OpenApiTagName`, `ErrorCodeType`, `AuthenticatedRequest`.
  - Type/request shapes with zero callers: `VerifyEmailRequest`, `ForgotPasswordRequest`, `ResetPasswordRequest`, `UpdateUserRoleRequest`.
  - Barrel re-exports trimmed: `lib/shared/types/index.ts` Prisma re-exports (kept `Campus`), `db/interfaces/types.ts` unused Prisma re-exports, `Vaga`/`TipoVaga`/`CategoriaEvento` repository re-exports, `lib/server/errors/index.ts` `errorResponse`, `lib/client/storage/index.ts` `StorageData`, `lib/shared/types/projeto.ts` `ProjetoAutorPublic`.
- **Dead code cleanup**: Removed 35 orphan source/test files with zero importers — 8 unused UI components (`background-gradient-animation`, `hover-border-gradient`, `hover-card`, `lamp`, `scroll-area`, `text-generate-effect`, `text-hover-effect`, `water-ripple-effect`), 13 unused `shared/` components (`banner`, `entidade-card`, `gradient-header`, `link-hover`, `overlapping-images`, `text-area`, `search-card-result`, `search-filters`, `user-card`, `vaga-profile-card`, `project-card-title`, `user-card-project`, `badges`), the entire `components/pages/vagas/nova-vaga/` stepper directory (7 files) superseded by the inline form at `src/app/vagas/novo/page.tsx`, the unused `analytics/posthog-server.ts`, 4 unconsumed barrel `index.ts` files (`lib/client/mapas`, `lib/server/db/interfaces`, `lib/server/services/auth`, `lib/server/services/email`), `components/pages/landing/entidades-carousel.tsx`, and `__tests__/utils/guias-mock-data.ts`.
- **Dependencies**: Dropped 7 unused dependencies — `@radix-ui/react-hover-card`, `@radix-ui/react-scroll-area`, `@radix-ui/react-toast` (project uses `sonner`), `three`, `@types/three`, `posthog-node`, `textarea-caret`.
- **Assets**: Removed `public/plus.png` and `public/plus_Dark.png` (only referenced by the deleted `banner.tsx`).

### Fixed
- **Projetos**: Project edit screen no longer misrepresents the principal author when the editor is a collaborator who does not administer the principal entidade. The "Postando como" field previously fell back to showing the editor's own name and avatar; it now displays the principal entidade read-only, with a note clarifying the user is editing as a collaborator (#201).

## [1.8.0] - 2026-05-04

### Added
- **SEO**: `src/app/sitemap.ts` — generates `sitemap.xml` listing every public page plus all `PUBLICADO` projetos, entidades, and guia sections. Revalidates hourly so new content reaches search engines without a redeploy.
- **SEO**: `src/app/robots.ts` — emits `robots.txt` allowing public routes and disallowing API, admin, auth, edit/create flows, and internal pages (`/api-docs`, `/metrics`).

### Changed
- **Projeto Page (SEO)**: `/projetos/[id]` is now server-rendered for `PUBLICADO` projects. Adds per-project `<title>`, `description`, OpenGraph/Twitter card with cover image, canonical URL, keywords from tags, and `CreativeWork` JSON-LD structured data. Drafts/archived projects render `noindex` and continue to fetch via the authenticated API path. The interactive parts (edit/archive, markdown rendering, similar section) live in a new client child component; React Query is hydrated via `initialData` so the page paints immediately.
- **Entidade Page (SEO)**: `/entidade/[slug]` is now server-rendered. Adds per-entidade `<title>` (with tipo label), description from `subtitle`/`descricao`, OG/Twitter card with `urlFoto`, canonical URL, and `Organization` JSON-LD (name, image, website, Instagram, LinkedIn, foundingDate, location).
- **Usuário Profile (SEO)**: `/usuarios/[slug]` is now server-rendered. Adds per-user `<title>`, description (curso + centro), OG/Twitter card with avatar, canonical URL, and `Person` JSON-LD with `affiliation` + `alumniOf`. Facade users render `noindex`.
- **Guias Page (SEO)**: `/guias/[[...parts]]` resolves the path on the server to emit per-page `<title>` and canonical URL — root, guia, secao, and subsecao each get a distinct title built from the breadcrumb (`Subsecao · Secao · Guia · Aquário`). Unknown sections/subsections emit `noindex`.
- **Landing Page (SEO)**: `/` now exports per-page `metadata` (title, description, OG/Twitter); previously inherited only the root layout's generic metadata. The interactive landing body moved to `src/app/landing-client.tsx`.
- **About / Recursos (SEO)**: `/sobre` and `/recursos` export per-page `metadata` with title, description, canonical, and OG.
- **Listing Pages (SEO)**: `/projetos`, `/entidades`, `/calendario`, `/calendario-academico`, `/mapas`, `/grades-curriculares` each get a sibling `layout.tsx` exporting per-route metadata. The client `page.tsx` files are unchanged — the layout supplies the `<title>` / OG that crawlers and social cards read from the static HTML shell.
- **Search**: Global search bar now indexes Projetos. Matches PUBLICADO projetos by `titulo`, `subtitulo`, and `tags`, opening the projeto detail page (`/projetos/[slug]`). The `/projetos` landing page is also returned as a static-page result.

## [1.7.1] - 2026-05-03

### Added
- **Navigation**: Add `Projetos` link to the desktop navbar and mobile hamburger menu.
- **Landing Page**: Add a "Projetos destaque" section inside the underwater area, above Recursos — an infinite-loop carousel showing 3 cards at a time, drawn from a random sample of the top projects by author count.
- **Projeto Page**: New "Projetos similares" section on `/projetos/[slug]` — shows up to 4 related projetos. Powered by a new `GET /api/projetos/[slug]/similar` endpoint that ranks PUBLICADO projetos server-side by shared autores (entidade > usuário) and tag overlap.
- **Projetos**: PostHog analytics across the projetos feature — `projetos_list_viewed` (initial mount + tab change), `projeto_viewed`, `projeto_link_clicked` (repositorio/prototipo/outro), `projeto_create_clicked`, `projeto_created`, `projeto_edited`, `projeto_archived`, and `projeto_unarchived`.

### Changed
- **Projetos**: Default ordering on `/projetos` now uses `dataInicio` (start date) instead of `criadoEm`, falling back to `criadoEm` for projects without a start date.
- **Landing Page**: Bump the GitHub stars stat to 80.
- **Sobre**: Refresh the Funcionalidades copy for semestre 2026.1 — list every live module (Guias, Entidades, Projetos, Vagas, Minhas Disciplinas, Grades Curriculares, Calendário Acadêmico, Mapas, busca global) and drop Vagas from the "em breve" list now that it's live.

### Fixed
- **Entidade**: Members table now scrolls horizontally instead of squeezing the Usuário column when a row enters edit mode. The user column has a guaranteed min-width and the table grows to fit the inline edit controls.
- **DatePicker**: Date picker popovers no longer fail to open when used inside dialogs (e.g. add-member form on entidade page, add-vínculo dialog on profile). Popover now runs in modal mode so the parent Dialog's focus trap doesn't immediately close it.
- **Projeto Page**: "Voltar" button on `/projetos/[id]` now returns to the previous page (e.g. the entidade page the user came from) instead of always going to `/projetos`. Falls back to `/projetos` when there's no in-app history.

## [1.7.0] - 2026-05-02

### Added
- **Projetos**: New `/projetos` feature — create, edit, publish/unpublish, archive, and delete projects with cover image, markdown body (Tiptap editor with image + link upload), tags, period, and external links.
- **Projetos**: Multi-author model — each `ProjetoAutor` references a `usuario`, an `entidade`, or both, with one `autorPrincipal`. Authorship grants edit access; entidade admins inherit it.
- **Projetos**: Listing page with search (titulo/subtitulo/tags), tipo filter, sort (recent/title/author count), and status tabs (`Publicados`, `Meus Publicados`, `Rascunhos`, `Arquivados`). Profile and entidade pages get the same status tabs for owners/admins.
- **Projetos**: Server-side authorization on every mutating route; non-`PUBLICADO` listings are auto-scoped to the caller.
- **Projetos**: Initial set of curated projects seeded from `content/aquario-projetos/projetos.csv`.

### Changed
- **ConfirmDeleteDialog**: Generalized — now accepts custom labels and a non-destructive variant.

## [1.6.0] - 2026-04-26

### Added

### Changed
- **Landing Page**: Replace animated gradient/blob hero with a cleaner static layout, animated wave divider, blue underwater feature section, and deep-water footer.
- **Navigation**: Redesign the desktop nav bar with a cleaner top-bar layout, compact resources menu, and static positioning on the landing page.
- **Navigation**: Align the desktop navbar width and horizontal padding with the main page content.
- **Search**: Show entity logos in command palette search results when available.
- **Sobre**: Restyle the about page to match the cleaner underwater landing page visual system.
- **Landing Page**: Replace the feature screenshots with an illustrated resources grid, including rotating real group logos and a lab map preview.
- **Landing Page**: Split the feature grid into focused card and illustration components.
- **Landing Page**: Lower the underwater wave divider slightly for a softer transition into the feature section.
- **Landing Page**: Animate the laboratory illustration as a rotating lab directory that randomizes through all labs in a loop.
- **Landing Page**: Add a Sobre section below the resources grid with a concise project introduction and live community stats.
- **Landing Page**: Align the underwater background color with the main title brand color.
- **Theme**: Align the global default page background with the landing and about pages.
- **Recursos**: Rename the resources overview route to `/recursos` across navigation, search, and landing links.
- **Recursos**: Reuse feature illustrations on the resources overview page and add a dedicated Minhas Disciplinas illustration.
- **Recursos**: Adapt shared feature illustrations for white resource cards while preserving the underwater landing style.

### Removed
- **Landing Page**: Remove the unused legacy `FeatureSection` component after replacing it with the feature card grid.

### Fixed
- **API Docs**: Align the `/search` OpenAPI response schema with the actual per-category search result payloads.
- **Analytics**: Add location metadata to landing page GitHub CTA tracking events.
- **Landing Page**: Make the underwater wave transition animation track section-relative scroll progress.
- **Search**: Prevent unsupported external entity logo URLs from being passed to `next/image`.
- **Search**: Add accessible labels, focus trapping, and a non-focusable backdrop to the command palette dialog.

## [1.5.1] - 2026-04-25

### Fixed
- **API Docs**: Add `/api` prefix to OpenAPI server URLs so "Try it out" requests in Scalar hit the correct endpoints (e.g. `/api/vagas` instead of `/vagas`)

## [1.5.0] - 2026-04-25

### Added
- **API Docs**: Interactive OpenAPI 3.1 documentation rendered with Scalar UI at `/api-docs`, covering all 56 API endpoints with request/response schemas, examples, and error codes (#149)
- **API Docs**: JSON spec endpoint at `GET /api/openapi` for tooling integration (Postman, Insomnia, SDK generators)
- **Auth**: Expand email validation to support all `.ufpb.br` subdomains (#181)
- **Tests**: Server-side auth service tests — authenticate, register, verify-email, reset-password, forgot-password, resend-verification, and middleware (66 new tests)
- **Tests**: Admin mutation tests — merge-facade-user service (12 tests), user deletion route, role update route, entity member add/update/delete routes (33 tests)
- **Tests**: Onboarding state machine integration tests — step ordering, conditional visibility, PAAS availability, semester-based logic, completion/skip mutations (18 tests)
- **Grades Curriculares**: Botão para exportar grade curricular como imagem PNG — "Com meu progresso" (barra de progresso e stats) e "Grade limpa" (#169)
- **UI**: DatePicker component with Calendar popover, pt-BR locale, and date range constraints
- **Search**: Global search command palette (Ctrl+K) with unified search across pages, guides, entities, jobs, disciplines, courses, and user profiles
- **Search**: PostgreSQL Full-Text Search with `unaccent` extension for accent-insensitive Brazilian Portuguese search, ranked by relevance with `ts_rank`
- **Search**: Recent search history stored in localStorage (up to 8 items)

### Changed
- **API**: Extract Zod validation schemas from route handlers into `src/lib/server/api-schemas/` for Next.js 15 App Router compatibility
- **Onboarding**: Hide onboarding entirely when between semesters — only show it when today falls within an active semester's date range
- **UI**: Replace native date inputs with DatePicker across all forms — entities, memberships, vagas, and calendar management (#167)
- **Dev Tools**: Add open/close animation and unify toggle button (#185)
- **Users**: Otimiza verificação de unicidade de slug em `prisma-usuarios-repository.ts`, limitando a consulta de existência a `select: { id: true }` para reduzir payload por iteração.

### Removed
- **Submodule**: Remove `aquario-vagas` git submodule and all references (repo was deleted). Vagas now fully served via backend API

### Fixed
- **CI**: Skip preview deployment for fork PRs to avoid failures from missing secrets
- **Search**: Sanitize `limit` query parameter as bounded integer to prevent invalid SQL LIMIT values
- **Search**: Guard against null `entidade.slug` to prevent navigation to `/entidade/null`
- **Search**: Fix Prettier formatting and ESLint curly-brace violations across search files
- **Calendário**: Fix exported calendar image for classes spanning multiple time slots — blocks now correctly occupy their full height instead of being clipped to a single row
- **Calendário**: Fix inconsistent time label font sizes in exported calendar image caused by unreset Canvas font state

## [1.4.0] - 2026-03-08

### Added
- **Dev Experience**: Pre-commit hook (via husky + lint-staged) auto-formats staged files with Prettier and fixes ESLint issues; pre-push hook runs `check-all` (lint, format check, type check) before pushing
- **Docs**: `REPLICANDO_NA_SUA_UNIVERSIDADE.md` — comprehensive guide for deploying Aquario at other universities, covering all external services (Vercel, Neon, Resend, PostHog, UptimeRobot), CI/CD setup, content adaptation, and branding customization
- **Dev Tools**: Entity admin toggle — select any entity and become/stop being its admin via dedicated `/api/dev/toggle-entidade-admin` endpoint
- **PostHog Analytics**: Expanded event tracking across all major user flows
  - **Auth flows**: `login_attempted`, `login_succeeded`, `login_failed` (with error type), `register_attempted`, `register_succeeded`, `register_failed`, `forgot_password_submitted`, `reset_password_submitted`, `reset_password_succeeded`, `email_verification_succeeded`, `email_verification_resent`
  - **Onboarding**: `onboarding_step_viewed`, `onboarding_step_completed`, `onboarding_step_skipped` (with `step_id`) — tracked in `OnboardingModal`
  - **Sobre**: `sobre_contact_clicked` via new `ContactButton` client component (page stays a server component)
  - **Mapas**: `mapa_room_clicked` (with `room_name` and `building_name`)
  - **Calendário Acadêmico**: `calendario_academico_view_changed` (lista/calendário toggle), `calendario_academico_semestre_changed`
  - **Grades Curriculares**: `grade_curricular_curso_selected` (with `curso_nome`)
  - **Entidades**: `entidade_detail_viewed` (with `entidade_name` and `entidade_type`) on `/entidade/[slug]`
  - **Usuários**: `usuario_profile_viewed` (with `user_slug`) on `/usuarios/[slug]`, only fires for other users' profiles

### Changed
- **Vagas — Nova Vaga**: Logos das entidades exibidos no dropdown de seleção na criação de vagas
- **Vagas page**: Added list/grid view mode toggle next to search bar; grid mode renders cards in 3-column layout matching the entidades page style
- **VacancyCard**: Standardized badges to use `Badge variant="outline"` with muted styling matching entity cards; added `variant` prop supporting `"list"` and `"grid"` display modes
- **Vaga detail page**: Redesigned to match the entidade detail page layout — ghost back button, hero section with entity name as primary identifier, inline meta info (date, deadline, salary), areas as badges, sections with `border-t` separators, and compact "other vagas" grid

## [1.3.0] - 2026-02-21


### Added
- **Onboarding System**: Multi-step wizard modal that guides new users through setting up their academic profile
  - 7-step flow: Welcome, Período Atual, Disciplinas Concluídas, Disciplinas do Semestre, Turmas, Entidades, Tudo Pronto
  - "Período Atual" step lets users pick their current semester (1–12, 12+, or "Já estou graduado") via button grid
  - `periodoAtual` string field on Usuario model, `PATCH /api/usuarios/me/periodo` endpoint
  - Reuses existing `CurriculumGraph` component in selection mode for concluídas/cursando steps
  - Concluídas step shows single "Salvar como Concluídas" button; cursando step shows "Salvar como Cursando"
  - Cursando step has two-page flow: intro message then graph selection
  - Concluídas and cursando steps always show, displaying user's existing selections
  - Embedded PAAS turma picker for turmas step
  - Entidades step with expandable cards showing start/end month pickers for membership dates
  - "Tudo pronto!" final step with links to profile page and /calendario
  - Per-semester steps (cursando, turmas) reappear each new semester
  - Uncloseable modal with progress indicator — users must complete or skip each step
  - `onboardingMetadata` JSON field on Usuario model stores step completion state
  - `GET/PATCH /api/usuarios/me/onboarding` API endpoints with deep-merge semantics
  - `useOnboarding` hook handles step resolution, mutations, and PAAS availability checks
- **Dev Tools Panel**: Toggle MASTER_ADMIN/USER role via `POST /api/dev/promote-admin` (dev-only, auth-protected)

- **Auth Pages Redesign**: Modernized login, registration, forgot-password, and reset-password pages
  - New `AuthLayout` component with split-panel design (branding panel + form panel)
  - New `PasswordInput` component with eye/eye-off visibility toggle
  - Replaced all hardcoded colors with design tokens (`bg-card`, `border-border`, `text-muted-foreground`, `bg-aquario-primary`)
  - Entrance animation on form container using `tailwindcss-animate`
- **Seed data**: Added "Outro" Centro and Curso for students from other departments

### Changed
- **Registration flow**: Removed Centro dropdown; users now pick from a single flat Curso list (centroId derived automatically)
- **Dev Tools — Reset Onboarding**: Now also clears disciplinas concluídas, disciplinas do semestre, and período atual for a full reset

### Fixed
- **Grade Curricular — Transitive Unlocking**: Selecting a discipline now transitively unlocks all dependents (not just one level deep)
- **Grade Curricular — Locked Discipline Opacity**: Disciplines marked as concluída no longer appear locked/transparent

### Removed
- Deleted unused `login-form.tsx` shadcn template component

### Added
- **Disciplinas por Semestre**: New `DisciplinaSemestre` table to persist which disciplines (and specific PAAS turmas) a user is taking per semester
  - API route `GET/PUT /api/usuarios/me/semestres/[semestreId]/disciplinas` with "ativo" shorthand for active semester
  - Server-side resolution of discipline codes from PAAS to database IDs
  - Snapshot fields (turma, docente, horario, codigoPaas) preserve volatile PAAS data
- **Minhas Disciplinas**: New personal semester dashboard at `/calendario` for logged-in users
  - Side-by-side layout: discipline list (left) + calendar grid (right)
  - Add/remove disciplines with search, pick PAAS turmas per discipline
  - Calendar auto-updates as turmas are selected
  - Non-logged-in users still see the original PAAS explorer with localStorage persistence
- **Marcar Disciplinas API**: `POST /api/usuarios/me/disciplinas/marcar` — atomic endpoint for setting discipline status (concluída/cursando/none) with mutual exclusivity enforced via transaction
- **Patch Disciplina Semestre API**: `PATCH /api/usuarios/me/semestres/[semestreId]/disciplinas/[id]` — update turma details on a single enrollment record
- **Disciplina Search API**: `GET /api/disciplinas/search?q=term` — public search by code or name
- **Grade Curricular — Dialog Actions**: Clicking a discipline opens a detail dialog with buttons to mark as Concluída or Cursando directly
- **Grade Curricular — Bulk Selection**: "Selecionar cadeiras" mode with dropdown save (Concluídas or Cursando), replacing the old concluída-only selection
- **Grade Curricular — Nudge Banner**: When user has cursando disciplines without turma, shows a purple banner linking to `/calendario`
- **Mobile Navigation**: Added "GRADES" link to hamburger menu for direct Grade Curricular access

### Changed
- **Minhas Disciplinas — Semester Validation**: Uses DB active semester as source of truth; turma selection and calendar are disabled when SACI data doesn't match the current semester, with user-facing warnings
- **Calendário → Minhas Disciplinas**: Renamed across navigation (desktop dropdown, mobile hamburger, recursos page, home page)
- **Semester Fallback**: When between semesters, the system now falls back to the next upcoming semester instead of returning nothing
- **Grade Curricular**: Unified click interaction model — first click shows dependencies, second click opens dialog (removed hover-based highlighting)
- **Grade Curricular**: Completed and cursando states now read directly from server data instead of local optimistic copies
- **Calendário**: Calendar export (ICS and Google Calendar) now uses semester start/end dates from the matching `SemestreLetivo` (based on the period in the PAAS data) instead of hardcoded `SEMESTER_END_DATE` constant and relative-to-today start dates
- **Calendário**: Replaced `alert()` calls with `toast.error()` from Sonner for consistent UX

### Fixed
- **API Routes**: Malformed JSON request bodies now return 400 instead of 500

## [1.2.0] - 2026-02-17

### Fix
- Added images for calendario academico that were missing

## [1.2.0] - 2026-02-17

### Added
- **Calendário Acadêmico**: Full academic calendar system for UFPB semester events
  - Database: `SemestreLetivo` and `EventoCalendario` models with `CategoriaEvento` enum (12 categories)
  - Backend: Repository pattern with Prisma, REST API routes for CRUD on semesters and events (including batch create for CSV import)
  - Admin page (`/admin/calendario-academico`): Manage semesters and events, CSV upload with auto-category detection, editable category dropdowns
  - Public page (`/calendario-academico`): Timeline/list view grouped by month and monthly calendar grid view, semester selector, category filter chips, current-day highlighting
  - Added to nav bar resources dropdown, main page, and recursos page
- **404 Page**: Custom not-found page with themed illustrations — anglerfish for dark mode (centered, glowing text) and empty fishbowl for light mode (side-by-side layout). Responsive design with stacked mobile layout.

### Changed
- **Release script**: GitHub Releases now include changelog notes from `CHANGELOG.md` alongside auto-generated commit notes

## [1.1.1] - 2026-02-11

### Fixed
- **User Search API**: `/api/usuarios?search=` now uses `withAuth` instead of `withAdmin`, allowing entity admins to search for users

### Changed
- **Grades Curriculares**: on mobile, disable hover-based dependency highlighting (use tap instead) and require double-tap to open detail dialog; on desktop, click opens dialog directly

### Added
- **Disciplinas Concluídas**: users can now mark disciplines as completed on the curriculum grid
  - New `DisciplinaConcluida` database table linking users to completed disciplines
  - API endpoints `GET/PUT /api/usuarios/me/disciplinas` for fetching and syncing completed disciplines
  - Selection mode toggle on the grades curriculares page (available when viewing own course)
  - Green checkmark visual for completed disciplines, amber ring for unlocked (prereqs met) disciplines
  - Progress bar showing completed obligatory disciplines count, percentage, and hours
  - Save button to persist progress to the server
  - Course progress card on the user profile page with mini progress bar and link to the grade

---

## [1.1.0] - 2026-02-07

### Added
- Curriculo system: `Curriculo`, `Disciplina`, `CurriculoDisciplina`, `PreRequisitoDisciplina`, and `Equivalencia` database tables
- `NaturezaDisciplina` enum (Obrigatória, Optativa, Complementar Flexiva)
- Each Curso can have multiple curriculos with one active at a time
- Seed imports curriculo data from `content/aquario-curriculos/` CSVs (4 courses, 247 disciplinas, 295 prerequisites, 199 equivalences)
- Admin "Cursos" page with CRUD management for Campus, Centros, and Cursos
- Backend CRUD API routes for Campus (`/api/campus`), Centros (`/api/centros`), and Cursos (`/api/cursos`)
- `ICampusRepository` interface and Prisma implementation
- Extended `ICentrosRepository` and `ICursosRepository` with create/update/delete methods
- Reusable `ConfirmDeleteDialog` component using shadcn AlertDialog
- Dependency checks (`countDependencies`) on Campus, Centro, and Curso repositories
- `HAS_DEPENDENCIES` error code for blocked deletions (409 Conflict)
- "Grades Curriculares" ferramenta: interactive curriculum graph visualization
  - Course selector dropdown to pick any curso
  - Visual graph with discipline nodes grouped by period (semester columns)
  - SVG bezier arrows showing prerequisite chains between disciplines
  - Color-coded nodes: blue (obrigatória), amber (optativa), green (complementar)
  - Hover highlights full dependency chain (prerequisites + dependents)
  - Toggle to show/hide optativas
  - Detail dialog on click with navigation through prerequisites and equivalences
  - Auto-selects logged-in user's course, or first available
- `ICurriculosRepository` and `GET /api/curriculos/grade` endpoint for grade data
- Added Grades Curriculares to recursos page, navigation dropdown, and landing page
- Production import script (`db:import-prod`) with batched queries for remote databases

### Changed
- Delete confirmation in admin Cursos page now uses proper dialog instead of browser `confirm()`
- DELETE API routes for Campus/Centro/Curso now check for related data and return 409 with descriptive message instead of silently failing
- Replaced Sistemas de Informação and Matemática Computacional courses with Engenharia de Robôs in seed
- Landing page hero button changed to "Explore a Grade Curricular"
- "Novo" badge moved from Mapas to Grades Curriculares on landing page

### Fixed
- CSV seed parser now trims headers to handle Windows-style line endings (fixes missing ementa/syllabus data)

---

## [1.0.15] - 2025-02-06

### Changed
- DiceBear avatars now use gender-based background colors (purple for female names ending in -a, blue for others)
- Tuned DiceBear avatar params: scale 70, fixed shape rotation and offset

### Fixed
- Allowed `api.dicebear.com` hostname and SVG images in Next.js image config

---

## [1.0.14] - 2025-02-06

### Fixed
- Applied DiceBear default avatars to all remaining user avatar spots (entity members section, add member form, members table)

---

## [1.0.13] - 2025-02-06

### Fixed
- Fixed `require-await` lint error in `useSearchUsers` hook that was breaking the build

---

## [1.0.12] - 2025-02-06

### Added
- Release script. Using it in the release command now.

## [1.0.11] - 2025-02-06

### Added
- Default avatars using DiceBear Thumbs API — users without a profile picture now get a unique, deterministic avatar based on their ID
- Facade users get a distinct whitish avatar color (`f1f4dc`), normal users get a random color from `0a5b83`, `1c799f`, `69d2e7`

### Changed
- Merged `constants/entity-types.ts` into `types/vaga.types.ts` — all vaga-related definitions now live in one file

### Removed
- Deleted `src/lib/shared/constants/` directory (only contained entity types, now in `vaga.types.ts`)
- Deleted unused `tadea` (lost & found) component

---

## [1.0.9] - 2025-02-05

### Added
- Add/Update user profile images
- Support for tracking membership `startedAt` and `endedAt` in `MembroEntidade`.
- Support for "facade" users (placeholders for real people that haven't logged in yet).
- **Admin Functionality**:
  - Ability to manually create facade users from the Admin panel.
  - Dialog to search and add members to an entity directly from its page.
  - CLI script (`npm run merge-facade-user`) to merge facade accounts into real user profiles while preserving history.
- Added Cargos: each Entidade can manage its cargos and memberships
- AI assistant guidelines (`.claude/CLAUDE.md`, `.cursor/rules.md`)
- **CI/CD Pipeline** (GitHub Actions + Vercel + Neon):
  - `preview.yml`: Preview deployments for PRs with unique Vercel URLs and Neon database branches
  - `staging.yml`: Staging deployment on push to main (resets Neon staging branch from main)
  - `production.yml`: Production deployment on GitHub Release (creates PR to update version badge)
  - `tests.yml`: Unit and integration tests on PR and push to main
  - Automatic cleanup of Neon branches when PRs close
  - Branch limit management (max 8 preview branches, auto-deletes oldest)
  - Neon endpoint polling to wait for database readiness
  - Vercel configured to only auto-build on main (other deploys via CLI)
- **Release automation**: `npm run release:patch:push` (and minor/major) creates tag, pushes, and creates GitHub Release in one command
- **Environment indicator**: `NEXT_PUBLIC_IS_STAGING` env var + console logs show current environment (dev/staging/production)
- **README badges**: Version, changelog, tests, production/staging links, "commits ahead" indicator showing unreleased changes
- Auto-update version badge on release via PR

### Changed
- Improved UI for entidades page
- **Refactored `apiClient`**: Now auto-prepends `API_URL`, simplifying all frontend API calls
- **Standardized frontend API services**: All services now use `apiClient` instead of raw `fetch()`
- **Standardized backend error format**: All API routes now throw `ApiError` with machine-readable `ErrorCode`
- Updated README-DEV.md with CI/CD workflow documentation
- Upgraded Node.js requirement from 18+ to 22+

### Removed
- **Removed in-memory database implementation**: Deleted unused memory repositories and `DB_PROVIDER` config. PostgreSQL via Docker or cloud is now the only option.
- **Removed Playwright E2E tests**: Simplified testing setup to Jest (unit) + Vitest (integration) only.

### Security
- **Preview deployments now use seed data only**: Prevents exposing production data in public preview URLs. Preview branches reset and seed instead of copying staging data.

### Fixed
- Fixed `postinstall` script location in package.json (was outside `scripts` block)
- Fixed failing unit tests due to error message changes

### Testing
- **Increased test coverage from 55% to 79%**
  - Added comprehensive tests for `api-error.ts` (37% → 97%)
  - Added tests for `api-client.ts` token refresh logic (28% → 88%)
  - Added tests for `entidades.ts` service methods (4% → 84%)
  - Expanded tests for `usuarios.ts` (30% → 78%)
- Fixed Vitest localStorage mock for integration tests
- Total: 71 new unit tests added

---

## [1.0.2] - 2024-12-24

### Changed
- **Upgraded Next.js from 14.2.18 to 15.5.9** (latest stable)
- **Upgraded ESLint from 8 to 9** (required by Next.js 15)
- Updated all route handlers to use async params (Next.js 15 breaking change)
- Updated all page components to use `React.use()` for params unwrapping

### Removed
- Removed unused `reactjs-tiptap-editor` library and related pages (-220 packages)
- Removed unused `react-quill` library
- Removed broken editor component

### Security
- **Fixed all npm audit vulnerabilities** (5 → 0)
  - Fixed glob vulnerability in eslint-config-next
  - Removed react-quill XSS vulnerability

## [1.0.1] - 2024-12-24

### Changed
- Default to in-memory database provider when `DATABASE_URL` is not set, allowing developers to run the app without any database setup

## [1.0.0] - 2024-12-24

### Added

#### Core Platform
- **Guides (Guias)**: Course-specific guides for CI-UFPB students
  - Ciência da Computação
  - Engenharia da Computação
  - Ciência de Dados e Inteligência Artificial
- **Entities (Entidades)**: Directory of labs, research groups, and student organizations
- **Maps (Mapas)**: Interactive campus maps with room locations
- **Opportunities (Vagas)**: Job listings, internships, and research positions
- **Calendar (Calendário)**: Academic calendar integration

#### Technical Foundation
- Next.js 14 App Router architecture
- PostgreSQL database with Prisma ORM
- In-memory database option for local development
- Authentication system with JWT
- Email verification flow
- Git submodules for content management

#### Developer Experience
- Comprehensive test suite (Jest, Vitest, Playwright)
- ESLint + Prettier configuration
- TypeScript strict mode
- Docker Compose for local database
- CI/CD ready structure

---

## How to Update This Changelog

When making changes, add entries under `[Unreleased]` in the appropriate category:

- **Added** — New features
- **Changed** — Changes in existing functionality
- **Deprecated** — Soon-to-be removed features
- **Removed** — Removed features
- **Fixed** — Bug fixes
- **Security** — Vulnerability fixes

Before releasing, move all `[Unreleased]` entries to a new version section with the release date.

### Release Commands

```bash
# Local only (creates tag but doesn't push or deploy)
npm run release:patch
npm run release:minor
npm run release:major

# Full release (creates tag, pushes, creates GitHub Release → deploys to production)
npm run release:patch:push   # Bug fixes (1.0.0 → 1.0.1)
npm run release:minor:push   # New features (1.0.0 → 1.1.0)
npm run release:major:push   # Breaking changes (1.0.0 → 2.0.0)
```

> **Note:** The `:push` commands require GitHub CLI (`gh auth login`)

[Unreleased]: https://github.com/aquario-ufpb/aquario/compare/v1.9.0...HEAD
[1.9.0]: https://github.com/aquario-ufpb/aquario/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/aquario-ufpb/aquario/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/aquario-ufpb/aquario/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/aquario-ufpb/aquario/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/aquario-ufpb/aquario/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/aquario-ufpb/aquario/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/aquario-ufpb/aquario/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/aquario-ufpb/aquario/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/aquario-ufpb/aquario/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/aquario-ufpb/aquario/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/aquario-ufpb/aquario/compare/v1.0.10...v1.1.0
[1.0.10]: https://github.com/aquario-ufpb/aquario/compare/v1.0.9...v1.0.10
[1.0.9]: https://github.com/aquario-ufpb/aquario/compare/v1.0.2...v1.0.9
[1.0.2]: https://github.com/aquario-ufpb/aquario/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/aquario-ufpb/aquario/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/aquario-ufpb/aquario/releases/tag/v1.0.0
