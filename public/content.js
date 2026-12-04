window.BLOCK_X = [620, 1280, 1960, 2640, 3300];
window.OBST_X = [360, 960, 1620, 2300, 2980];
window.ENEMY_X = [480, 1120, 1780, 2480, 3150];
window.BRICK_PLATFORMS = [
  { x: 560, y: 82, count: 3 },
  { x: 1220, y: 82, count: 3 },
  { x: 1900, y: 82, count: 3 },
  { x: 2580, y: 82, count: 3 },
  { x: 3240, y: 82, count: 3 }
];

window.SKILLS = [
  {
    n: '01',
    title: 'Bank First',
    skillBadge: 'Habilidade 1/5: Super Tamanho!',
    unlock: 'Conta digital, cartões e pagamentos no centro do App, criando hábito diário. (Você cresceu de tamanho!)',
    q: 'O que significa "Bank First, não Bank Only"?',
    options: [
      'Esconder seguros e serviços para o App parecer só um banco.',
      'Centralizar as operações financeiras para criar hábito, mantendo seguros e serviços integrados.',
      'Transformar a Porto em um banco digital e abandonar as outras verticais.',
    ],
    correct: 1,
  },
  {
    n: '02',
    title: 'Simples e Preciso',
    skillBadge: 'Habilidade 2/5: Passo Veloz!',
    unlock: 'Controle remoto: pagar vários boletos em poucos toques. (Agora você anda mais rápido!)',
    q: 'Qual é a filosofia do princípio "Simples e Preciso"?',
    options: [
      'Colocar todos os serviços possíveis na home.',
      'Adicionar um atalho novo em cada tela.',
      'Subtrair o óbvio para adicionar o significativo.',
    ],
    correct: 2,
  },
  {
    n: '03',
    title: 'Preditivo e Proativo',
    skillBadge: 'Habilidade 3/5: Super Pulo!',
    unlock: 'O App avisa, previne e orienta antes de você precisar pedir. (Agora você pula mais alto!)',
    q: 'Como o App age no princípio "Preditivo e Proativo"?',
    options: [
      'Age antes de o cliente pedir, alertando e orientando no momento certo.',
      'Espera o cliente abrir uma solicitação para só então agir.',
      'Envia a mesma oferta para todos os clientes ao mesmo tempo.',
    ],
    correct: 0,
  },
  {
    n: '04',
    title: 'Personalizado',
    skillBadge: 'Habilidade 4/5: Poder de Fogo!',
    unlock: 'A home se molda ao seu perfil e aos seus hábitos. (Botão FOGO desbloqueado!)',
    q: 'O que muda na home conforme o perfil de quem acessa?',
    options: [
      'A cor do tema e o nome do App.',
      'A ordem dos blocos e a relevância dos conteúdos.',
      'Apenas o idioma dos textos.',
    ],
    correct: 1,
  },
  {
    n: '05',
    title: 'Dados Integrados',
    skillBadge: 'Habilidade 5/5: Fogo Duplo!',
    unlock: 'WhatsApp, App e atendimento falando a mesma língua, em tempo real. (Pronto para vencer o Sr. Complexo!)',
    q: 'Você pediu um guincho pelo WhatsApp e abriu o App. O que acontece?',
    options: [
      'Você precisa pedir o guincho de novo dentro do App.',
      'Você recebe um e-mail com o andamento algumas horas depois.',
      'O card "Seu guincho chega em 5 minutos" aparece no topo da home.',
    ],
    correct: 2,
  },
];
