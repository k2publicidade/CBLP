const nav = (f, label) => f.locator('nav button', { hasText: label });
module.exports = [
  {
    id: 'v1', out: '01-cadastro-e-carteirinha.mp4',
    cfg: {
      duration: 18, introEyebrow: 'Fase 1 · Cadastro e vínculos', introTitle: 'Uma identidade.<br>Toda a trajetória.', introSub: 'Cadastro único e carteirinha digital da CBLP',
      outroTitle: 'App CBLP', outroSub: 'Cadastro · Demandas · Treinamento · Cursos', outroFoot: 'Proposta K2 Publicidade',
      captions: [
        { t0: 2.3, t1: 6.6, step: 'Acesso por perfil', eyebrow: 'Uma conta, nove perfis', title: 'Cada pessoa vê o que lhe cabe', sub: 'Atletas, treinadores, árbitros, federações, entidades e gestão no mesmo app.' },
        { t0: 6.6, t1: 11.2, step: 'Minhas atividades', eyebrow: 'Início personalizado', title: 'O que depende de você, com prazo', sub: 'Treino do dia, documentos a renovar e pedidos da CBLP em um só lugar.' },
        { t0: 11.2, t1: 15.8, step: 'Carteirinha digital', eyebrow: 'Identificação digital', title: 'Carteirinha com QR verificável', sub: 'A conferência mostra só o necessário: função, instituição, situação e vigência.' },
      ],
    },
    actions: [
      { t: 3.3, t1: 4.6, scroll: 420 },
      { t: 5.6, tap: f => f.getByRole('button', { name: /^Ana Beatriz/ }) },
      { t: 7.6, t1: 9.0, scroll: 380 },
      { t: 9.4, t1: 10.3, scroll: 0 },
      { t: 11.0, tap: f => f.getByRole('button', { name: /Carteirinha digital/ }) },
      { t: 14.1, tap: f => f.getByRole('button', { name: 'Testar conferência' }) },
    ],
  },
  {
    id: 'v2', out: '02-gestao-de-demandas.mp4',
    prep: async (f) => { await f.getByRole('button', { name: /^Juliana/ }).click(); await nav(f, 'Demandas').click(); },
    cfg: {
      duration: 18, introEyebrow: 'Fase 2 · Gestão de demandas', introTitle: 'Nenhum pedido<br>se perde.', introSub: 'Protocolo, responsável, prazo e histórico em cada solicitação',
      outroTitle: 'App CBLP', outroSub: 'Cadastro · Demandas · Treinamento · Cursos', outroFoot: 'Proposta K2 Publicidade',
      captions: [
        { t0: 2.3, t1: 6.6, step: 'Fila e prazos', eyebrow: 'Atendimento', title: 'Fila com protocolo, setor e prazo', sub: 'Vencidas aparecem primeiro. Cada solicitação tem um responsável.' },
        { t0: 6.6, t1: 11.2, step: 'Conversa', eyebrow: 'Comunicação separada', title: 'Mensagem ao usuário, nota só da equipe', sub: 'Notas internas e anexos ficam restritos à gestão, mesmo quando a demanda muda de setor.' },
        { t0: 11.2, t1: 15.8, step: 'Histórico', eyebrow: 'Rastreabilidade', title: 'Do protocolo à decisão, tudo registrado', sub: 'Triagem, complemento, encaminhamento ao gestor e conclusão com data e autor.' },
      ],
    },
    actions: [
      { t: 3.4, t1: 4.8, scroll: 300 },
      { t: 5.0, t1: 5.6, scroll: 0 },
      { t: 6.1, tap: f => f.getByRole('button', { name: /^Comigo/ }) },
      { t: 7.6, tap: f => f.getByRole('button', { name: /Declaração de vínculo/ }).first() },
      { t: 8.4, t1: 9.3, scroll: 430 },
      { t: 10.1, tap: f => f.getByRole('tab', { name: /Notas internas/ }) },
      { t: 11.9, tap: f => f.getByRole('tab', { name: /Histórico/ }) },
      { t: 12.7, t1: 13.9, scroll: 500 },
      { t: 14.7, tap: f => f.getByRole('button', { name: 'Ações da demanda' }) },
    ],
  },
  {
    id: 'v3', out: '03-treinos-e-cursos.mp4',
    prep: async (f) => { await f.getByRole('button', { name: /^Ana Beatriz/ }).click(); await nav(f, 'Treinos').click(); },
    cfg: {
      duration: 19, introEyebrow: 'Fases 3 e 4 · Treinamento e cursos', introTitle: 'Do treino<br>ao certificado.', introSub: 'Prescrição, execução e formação no mesmo cadastro',
      outroTitle: 'App CBLP', outroSub: 'Cadastro · Demandas · Treinamento · Cursos', outroFoot: 'Proposta K2 Publicidade',
      captions: [
        { t0: 2.3, t1: 6.6, step: 'Treino do dia', eyebrow: 'Prescrição', title: 'O treino do dia, direto do treinador', sub: 'Plano, sessão, cargas e orientações. Só o treinador vinculado prescreve.' },
        { t0: 6.6, t1: 11.6, step: 'Registro', eyebrow: 'Execução', title: 'Registro em segundos, até sem internet', sub: 'Carga, esforço percebido e vídeo. Sincroniza sem duplicar quando a conexão volta.' },
        { t0: 11.6, t1: 16.6, step: 'Cursos', eyebrow: 'Formação', title: 'Cursos com progresso e certificado', sub: 'Retome de onde parou, faça a avaliação e receba o certificado verificável.' },
      ],
    },
    actions: [
      { t: 3.6, t1: 4.9, scroll: 330 },
      { t: 5.0, t1: 5.6, scroll: 0 },
      { t: 6.2, tap: f => f.getByRole('button', { name: 'Registrar treino' }).first() },
      { t: 7.7, tap: f => f.getByRole('tab', { name: 'Parcial' }).nth(1) },
      { t: 8.3, t1: 9.8, scroll: 1400 },
      { t: 10.6, tap: f => f.getByRole('button', { name: '8', exact: true }) },
      { t: 12.0, tap: f => f.locator('nav button', { hasText: 'Cursos' }) },
      { t: 13.8, tap: f => f.getByRole('button', { name: /Continue de onde parou/i }) },
    ],
  },
];
const base = module.exports;
const vert = (id, newId, out) => { const o = base.find(x => x.id === id); return { ...o, id: newId, out, cfg: { ...o.cfg, vertical: true } }; };
module.exports.push(vert('v2', 'v2v', '02-gestao-de-demandas-9x16.mp4'), vert('v3', 'v3v', '03-treinos-e-cursos-9x16.mp4'));
