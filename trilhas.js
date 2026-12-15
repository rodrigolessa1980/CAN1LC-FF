// Trilhas do CAN1L Training Center (Módulo 24 do mapeamento estratégico).
// Conteúdo interno: visível somente para membros ativos.
// funcoes: quais funções veem a trilha ('*' = todos). ADM vê todas.
module.exports = [
  {
    id: 'fundamentos', funcoes: ['*'], titulo: 'Fundamentos', publico: 'Todos os membros',
    resumo: 'A base de todo atleta da matilha: precisão, movimento e configuração.',
    modulos: [
      { id: 'fund-mira', titulo: 'Mira', desc: 'Controle de recoil, puxada de capa e consistência no primeiro tiro.' },
      { id: 'fund-mov', titulo: 'Movimentação', desc: 'Strafe, agachar, pular e trocar de cobertura sem perder a mira.' },
      { id: 'fund-gelo', titulo: 'Gelo (parede de gel)', desc: 'Gelo rápido, gelo de proteção, de avanço e de reviver.' },
      { id: 'fund-hud', titulo: 'HUD', desc: 'Layout de botões adequado ao dispositivo e ao número de dedos.' },
      { id: 'fund-sens', titulo: 'Sensibilidade', desc: 'Ajuste, testes e registro da sua sensibilidade de referência.' }
    ]
  },
  {
    id: 'rushadores', funcoes: ['Rushador 1 (Entry Fragger)', 'Rushador 2 (Second Fragger)', 'Flanqueador (Flanker)', 'Coringa (Flex)', 'Finalizador (Finisher)', 'Fullgás'], titulo: 'Rushadores', publico: 'Rushador 1, 2 e 3',
    resumo: 'Entrada, troca de eliminações e avanço coordenado.',
    modulos: [
      { id: 'rush-entrada', titulo: 'Rushador 1 — Abertura', desc: 'Primeira entrada, tempo de rush e informação para o squad.' },
      { id: 'rush-troca', titulo: 'Troca de eliminações', desc: 'Trade kill: punir quem derrubou o companheiro.' },
      { id: 'rush-cobertura', titulo: 'Rushador 2 — Acompanhamento e cobertura', desc: 'Seguir a abertura e garantir o espaço conquistado.' },
      { id: 'rush-flanco', titulo: 'Rushador 3 — Flanqueamento coordenado', desc: 'Atacar pelo lado no tempo certo da chamada.' },
      { id: 'rush-recuo', titulo: 'Recuo', desc: 'Saber quando abortar o rush e reagrupar.' }
    ]
  },
  {
    id: 'suporte', funcoes: ['Suporte (Support)', 'Sniper', 'Fuzileiro (Rifler)', 'Âncora (Anchor)', 'Granadeiro (Grenadier)', 'Coringa (Flex)'], titulo: 'Suporte', publico: 'Suportes',
    resumo: 'Proteção do squad à média e longa distância.',
    modulos: [
      { id: 'sup-dist', titulo: 'Cobertura de média e longa distância', desc: 'Posição elevada, ângulos e dano de pressão.' },
      { id: 'sup-com', titulo: 'Comunicação', desc: 'Calls curtas: direção, distância, vida do inimigo.' },
      { id: 'sup-util', titulo: 'Utilitários', desc: 'Granadas, fumaça e gelo a serviço do time.' },
      { id: 'sup-rec', titulo: 'Recuperação', desc: 'Reviver com segurança e gerenciar kits.' },
      { id: 'sup-prot', titulo: 'Proteção do squad', desc: 'Cobrir rotações e retaguarda.' }
    ]
  },
  {
    id: 'igl', funcoes: ['Capitão (IGL)', 'Batedor (Scout)'], titulo: 'Capitão / IGL', publico: 'Capitães e candidatos a IGL',
    resumo: 'Leitura de jogo e tomada de decisão.',
    modulos: [
      { id: 'igl-rot', titulo: 'Rotação', desc: 'Planejar caminhos e veículos para cada fase da safe.' },
      { id: 'igl-zona', titulo: 'Leitura de zona', desc: 'Antecipar o fechamento e escolher posições.' },
      { id: 'igl-calls', titulo: 'Chamadas', desc: 'Calls claras, uma voz no comando.' },
      { id: 'igl-dec', titulo: 'Decisões', desc: 'Lutar, rotacionar ou segurar: critérios objetivos.' },
      { id: 'igl-rec', titulo: 'Gestão de recursos', desc: 'Kits, munição, gelo e habilidades do squad.' }
    ]
  },
  {
    id: 'squad', funcoes: ['*'], titulo: 'Squad', publico: 'Squads e line-ups',
    resumo: 'Sincronia e treino coletivo até o nível de scrim.',
    modulos: [
      { id: 'sq-sinc', titulo: 'Sincronia', desc: 'Entrar, atirar e recuar juntos.' },
      { id: 'sq-pos', titulo: 'Posicionamento', desc: 'Formação por função em cada tipo de terreno.' },
      { id: 'sq-com', titulo: 'Comunicação', desc: 'Protocolo de calls do squad CAN1L.' },
      { id: 'sq-resg', titulo: 'Resgate', desc: 'Reviver sob pressão com gelo e cobertura.' },
      { id: 'sq-sit', titulo: 'Treino de situações', desc: 'Cenários repetidos: 1v2, final de safe, terceira parte.' },
      { id: 'sq-scrim', titulo: 'Scrims', desc: 'Participação em scrims e registro de resultados.' }
    ]
  },
  {
    id: 'conduta', funcoes: ['*'], titulo: 'Conduta', publico: 'Obrigatória para todos',
    resumo: 'O padrão de comportamento de quem veste o escudo.',
    modulos: [
      { id: 'con-fair', titulo: 'Fair play', desc: 'Somente métodos permitidos pelo jogo. Zero tolerância a trapaça.' },
      { id: 'con-resp', titulo: 'Respeito', desc: 'Com adversários, companheiros, DOGs e CATs.' },
      { id: 'con-disc', titulo: 'Disciplina', desc: 'Pontualidade, presença e compromisso com o calendário.' },
      { id: 'con-regras', titulo: 'Regras da guilda', desc: 'Estatuto interno, hierarquia e canais oficiais.' },
      { id: 'con-prep', titulo: 'Preparação competitiva', desc: 'Rotina, descanso e mentalidade para competir.' }
    ]
  }
];
