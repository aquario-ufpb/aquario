# Validação do planejador e calendário

Validação atualizada em 02/01/2027, com a `main` em `fc20627` integrada à branch, usando PostgreSQL descartável, Chrome e build de produção. Nenhuma carga foi enviada aos serviços públicos: o teste de concorrência usa respostas controladas. As consultas públicas de verificação foram individuais.

## Comportamentos revisados

- Oferta pública SIGAA: cache persistente de duas horas, compartilhamento de consultas simultâneas, fila de duas consultas ativas e oito em espera. Resultados já em cache são atendidos antes da fila; saturação do portal não impede leitura de cursos em cache.
- Leitores simultâneos do mesmo curso compartilham também a leitura inicial do banco. A regressão simula mil leitores do mesmo curso e cem outros cursos em cache enquanto a fila do portal está cheia.
- Consultas autenticadas têm orçamento de 40 requisições/minuto por sujeito de token verificado, evitando que alunos da mesma rede disputem o orçamento do IP. Visitantes e tokens inválidos permanecem no orçamento por IP. Atualizações forçadas continuam exigindo conta existente e limite de três por minuto.
- Todas as optativas pendentes do nível 0 continuam incluídas na busca. Ocultar a lista ou desmarcar sua inclusão nas combinações não remove ofertas carregadas.
- Currículos ausentes no catálogo local são buscados pelo curso/campus e código exato no SIGAA. A estrutura pública usa cache de 24 horas, compartilha consultas simultâneas e limita quatro buscas distintas por processo. Não consulta cada componente individualmente nem presume pré-requisitos/equivalências omitidos pelo portal público.
- A página de grades pesquisa os cursos do catálogo público e lista todos os currículos publicados de cada curso/campus, incluindo históricos. O código importado distingue campi com nomes iguais quando há uma única correspondência. Estruturas públicas podem ser visualizadas sem conta ou curso local cadastrado; os IDs externos não são enviados às ações manuais de matrícula. Regras privadas importadas são aplicadas apenas ao currículo correspondente, fora do cache público, preservando E/OU no fluxograma.
- O cálculo continua em Web Worker, com limite de nós/tempo, cancelamento e possibilidade de usar dados parciais enquanto a consulta prossegue.
- O onboarding aguarda as primeiras leituras de perfil e semestre e consulta SACI apenas quando a etapa de turmas precisa da oferta. Depois de avançar por uma oferta indisponível, uma reconexão não substitui o formulário aberto; a decisão é reavaliada por usuário, semestre e centro. Etapas já concluídas permanecem visíveis. O semestre é extraído da descrição publicada, sem exigir que o texto inteiro seja apenas o número do período.
- Listas longas da análise de bloqueios mostram cinco itens inicialmente, com expansão e recolhimento. A grade curricular por período continua mostrando todas as disciplinas.
- O diálogo de conexão usa os IDs acessíveis gerados pelo Radix para associar título e descrição.
- Suítes que compartilham o banco descartável executam sequencialmente, evitando que a limpeza dos testes SIGAA apague os dados de outra suíte.

## Verificações

- Jest: 1.098 testes em 131 suítes. Vitest: 178 casos distintos aprovados (137 de integração geral e 41 de persistência SIGAA); dois casos permanecem explicitamente ignorados. Os 41 casos de persistência foram executados antes e depois das reversões de migrations, em PostgreSQL descartável, com verificação de ausência de drift.
- Currículo público 692006 de Ciência da Computação em Rio Tinto: endpoint local HTTP 200, 86 componentes, 40 optativas e 31 componentes no nível 0. Navegador confirmou o carregamento automático e o link oficial sem exceções JavaScript; nessa interação, apenas o histórico acadêmico e a oferta foram controlados. A estrutura curricular foi lida pela API real e pelo cache local.
- Catálogo público com 127 cursos. Verificações reais adicionais: Veterinária/Areia, currículo 532012, 113 componentes; Direito/Santa Rita, 49/012008, 97 componentes. Navegador sem autenticação percorreu os três cursos e trocou para o currículo histórico 0692006; não houve exceções JavaScript ou rolagem horizontal da página em 390 px. Outra interação confirmou a resolução do 692006 a partir de “Ciência da Computação”, sem campus informado.
- Lint, formatação, TypeScript, migrations e build de produção.
- Playwright local: cadastro/login de conta descartável e quatro testes de análise de bloqueios passaram no servidor de desenvolvimento, após compilar o build de produção. A verificação anterior também executou os quatro casos no build de produção. Navegador em 1280 e 390 pixels: planejador, mapa curricular e calendário; ausência de rolagem horizontal na página e de exceções JavaScript.
- Fluxo adicional no navegador: comparação condicional explícita com dados acadêmicos incompletos, cálculo em Worker, expansão/recolhimento de bloqueios, popover de fixação, recálculo, download PNG e salvar/carregar cenário. Alterar disponibilidade não repete a consulta de ofertas. SACI é consultado somente nas duas visitas ao calendário da sequência validada.
- Login, perfil, currículo e cenários usam a API e o banco locais. Ofertas usadas nas interações do navegador são controladas; não representam vagas reais.
- Endpoints públicos SIGAA e SACI responderam HTTP 200 na verificação individual. Isso não garante disponibilidade futura nem valida a conexão acadêmica privada de um aluno.

## Dependências

O lockfile atualiza Next.js e eslint-config-next de forma compatível para 15.5.31, além de cross-spawn e DOMPurify. O audit de produção passou de dois alertas críticos para zero.

Ainda existem alertas não críticos no audit. Entre os caminhos que o npm propõe estão migrações principais de Zod/OpenAPI e Next.js, além de dependências transitivas. O JSON completo da auditoria deve ser refeito na data do deploy (`npm audit --omit=dev`); contagens e versões corrigidas podem mudar. Não foi aplicada atualização forçada que altera APIs públicas de dependências.

## Limites antes de uma liberação ampla

Os testes de rajada verificam deduplicação e limites no código; não medem capacidade da hospedagem com mil usuários reais. A fila é por processo, enquanto cache e orçamento são persistidos no PostgreSQL. Mais réplicas podem aumentar o total de consultas simultâneas ao portal. Validar latência, conexões de banco e respostas 429/502 em staging com a topologia real continua necessário para dimensionar o lançamento.

A conexão SIGAA privada foi validada por testes de contrato e persistência, sem executar importação real com credenciais de aluno. O ambiente de produção precisa ter conector, origens permitidas e serviço de email configurados. O cadastro em produção permanece bloqueado quando o email não está configurado; esse comportamento foi confirmado no ambiente de teste, sem enfraquecer a verificação de contas.
