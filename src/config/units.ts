// Registry multi-tenant do Painel de Agendamento.
// Fonte única da verdade: cada unidade -> tabela VIVA no Supabase compartilhado
// (projeto ehlpmukjdknnyhkycncb). Adicionar unidade nova = 1 entrada aqui.
//
// `respStyle` diz qual grafia das colunas de responsável a tabela usa, para o
// hook saber onde ESCREVER (a leitura já faz coalesce de todas as grafias):
//   - "accented" -> "Responsável Agendamento" / "Responsável Atendimento"
//   - "ascii"    -> Responsavel_Agendamento   / Responsavel_Atendimento
// Tabelas que não tinham responsável ganharam o par ASCII na migração aditiva.

export type RespStyle = "accented" | "ascii";

// Config opcional POR UNIDADE. Só as unidades que a declaram ganham os campos
// clínicos extras e as categorias próprias; as demais seguem o comportamento
// padrão (Select "Tipo" com Avaliação/Agendamento, sem presença/origem/agendou).
// Colunas de suporte (Agendou/Origem/Presenca/Justificativa) precisam existir
// na tabela da unidade — ver migração fisio_vida_campos_agendou_origem_presenca.
export interface UnitConfig {
  categorias?: string[]; // substitui as opções fixas do Select "Tipo"
  agendou?: boolean;     // campo "Paciente agendou?" (Sim/Não)
  origem?: boolean;      // campo "Origem do paciente" (Convênio/Particular)
  // Relatório por NOME de convênio (Cabergs, AFISVEC, Banco Central...) e
  // cruzamento profissional x convênio na aba Relatórios. Só faz sentido onde
  // o convênio está escrito no Procedimento — é derivado, não é campo.
  convenios?: RegraConvenio[];
  presenca?: boolean;    // registro de presença/falta (com/sem justificativa)
  // Fluxo de COMPARECIMENTO (OdontoCompany, 20/11/2026). O bot pergunta ao
  // paciente 1h depois da consulta e grava a resposta; ligar isto faz o painel
  // trabalhar em cima disso:
  //   - a agenda mostra só Compareceu / Faltou / Aguardando resposta / Marcar
  //     presença / Agendado. Sai o par Confirmado×Pendente, que só dizia por
  //     onde a linha nasceu (`Confirmação`=OK = automação do WhatsApp) e era
  //     lido como "o paciente confirmou" — virou desconfiança no painel todo;
  //   - presença em 1 clique no card do dia e no painel de pendências;
  //   - mostra se quem respondeu foi o PACIENTE (bot) ou a recepção;
  //   - LIMPA presença/comparecimento ao remarcar — a remarcação reaproveita a
  //     mesma linha, então sem isso a falta da consulta antiga viaja para a
  //     data nova e o bot nunca pergunta de novo;
  //   - esconde "Paciente agendou?" (a IA grava "IA V3" nessa coluna) e soma o
  //     quadro semanal compareceu × faltou nos Relatórios.
  // Exige Comparecimento_Perguntado_Em/_Resposta/_Respondido_Em na tabela E nas
  // views por unidade (migração odonto_views_expoem_comparecimento).
  comparecimento?: boolean;
  criar?: boolean;       // botão "Novo agendamento" (+ recorrência) no painel
  excluir?: boolean;     // botão "Excluir" no modal de detalhes (DELETE no banco)
  // Botão "Excluir todos os futuros deste paciente" no modal: apaga TODAS as
  // sessões com Data > agora do mesmo paciente (telefone, ou nome quando sem
  // telefone) — não só as da recorrência aberta. Requer policy anon de DELETE.
  excluirFuturos?: boolean;
  atendentes?: boolean;  // cadastro de atendentes (alimenta o dropdown de responsável)
  nameCol?: string;      // coluna física do nome ao INSERIR (default "Nome")
  phoneCol?: string;     // coluna física do telefone ao INSERIR (default "Número")
  busca?: boolean;       // barra de busca de paciente (nome/telefone) na aba Agenda
  // Filtro por profissional (Resp. atendimento) na aba Agenda: dropdown com os
  // nomes da base + legenda de cores clicável. Match por prefixo normalizado.
  filtroProfissional?: boolean;
  // "Resp. atendimento" escolhido numa lista fechada (cadastro de atendentes),
  // sem texto livre. Texto livre gerava grafias diferentes da mesma pessoa.
  profissionaisFechados?: boolean;
  // Relatório de clínica sem venda: some com faturamento/ticket/conversão,
  // "Quem mais agendou" e taxa de confirmação (campos que a unidade não usa
  // e que só apareciam zerados) e os KPIs passam a ser de presença.
  relatorioClinico?: boolean;
  editarData?: boolean;  // editar data/horário no modal (+ propagar às sessões futuras)
  // Editar/adicionar o telefone no modal de detalhes. Ao salvar, preenche também
  // as demais sessões do MESMO paciente que estão sem telefone (linha sem fone é
  // invisível para a IA e para os lembretes — herança de import sem match).
  editarTelefone?: boolean;
  addCategorias?: boolean; // cadastro de categorias extras pela UI (tabela painel_categorias)
  addProcedimentos?: boolean; // cadastro de procedimentos pela UI (tabela painel_procedimentos)
  // Cor por profissional (Resp. atendimento): primeiro nome -> cor da paleta
  // (ver src/lib/profissional-cores.ts). Match por prefixo, sem acento/caixa.
  cores?: Record<string, string>;
  // Lê do servidor só a janela de datas que a tela usa, em vez da tabela inteira.
  // Exige a coluna gerada `data_key` na tabela E nas views da unidade (migração
  // odonto_agenda_data_key_sortable) — sem ela o filtro devolve erro de coluna
  // inexistente. Ligada só onde a coluna existe; as outras unidades seguem
  // baixando tudo, como sempre. Ver src/lib/agenda-janela.ts.
  // Motivo: 08/12/2026, Vila Helena baixava 973 linhas / 586 KB por abertura
  // (e por volta de aba) para desenhar um mês de 77.
  janelaData?: boolean;
  // Aba "Lista e exportação" (OdontoCompany, 08/12/2026): a agenda em lista, com
  // filtro por situação (compareceu / faltou / desmarcou...), por quem agendou
  // (IA, colaborador pelo WhatsApp, recepção pelo painel), unidade, tipo e
  // origem, e exportação em Excel e PDF. Liga também o campo "Quem está
  // agendando" no criar, que é o que dá NOME ao agendamento feito pelo painel
  // (o painel não tem login). Ver src/lib/relatorio-agenda.ts.
  relatorioAgenda?: boolean;
  // Número WhatsApp da unidade (coluna Canal) -> nome da unidade, para a coluna
  // "Unidade" da lista nas tabelas que atendem mais de uma clínica.
  canais?: Record<string, string>;
  horarioUnico?: boolean;      // bloqueia 2+ pacientes no MESMO horário (Data exata)
  // Janela de almoço fechada para agendamento. Início inclusivo, fim exclusivo
  // (com 12:30-14:00, as 14:00 continuam livres — é a reabertura).
  almoco?: { inicio: string; fim: string };
  // Bloqueia agendar em feriado: nacionais são calculados no app e os próprios
  // da unidade (padroeiro, emenda, recesso) são cadastrados pela tela
  // (tabela painel_feriados). Ver src/lib/agenda-bloqueios.ts.
  feriados?: boolean;
  mostrarLembretes?: boolean;   // mostra no modal o status do lembrete (colunas "1 Dia antes"/"No dia")
  relatorioPaciente?: boolean;  // aba Relatórios: ficha por paciente (sessões, faltas, avisos, convênio)
  webhookAgendamento?: string; // n8n: confirmação por WhatsApp ao criar agendamento pelo painel
  webhookPresenca?: string;    // n8n: NPS (Compareceu) / mensagem de falta (Faltou) ao registrar presença
  // n8n: sincroniza a presença com o card do paciente no funil do WTS
  // (Compareceu = ganho + cópia no painel Doutores; Faltou = coluna Faltou).
  // Webhook SEPARADO do de presença de propósito: falha na sincronização do
  // card nunca pode atrasar nem impedir a mensagem ao paciente.
  webhookPresencaCard?: string;
  // Espelho no ERP Infosoft ilife. `infosoft` liga os campos opcionais de
  // paciente (CPF/nascimento/sexo/e-mail — obrigatórios no POST /agendar do
  // ERP) no modal de criação; `webhookInfosoft` recebe os 3 eventos
  // (agendamento_criado / agendamento_reagendado / agendamento_excluido) numa
  // URL só — o n8n resolve cadastro, de-para e chama o ERP. Separado do
  // webhookAgendamento: falha no espelho nunca afeta a mensagem ao paciente.
  infosoft?: boolean;
  webhookInfosoft?: string;
  // Espelho no Careflow/SISO (rede GIO). `careflow` liga o status do espelho na
  // ficha, o aviso de recusa ao criar e o painel "Agenda SISO" (o que a recepção
  // marcou lá + pendências de cancelamento). `webhookCareflow` recebe os 3
  // eventos (criado/reagendado/excluído); o n8n pré-cadastra a paciente pelo
  // telefone e grava no SISO. A API do SISO não cancela nem remarca: o que o
  // painel desfaz vira pendência para a recepção desfazer lá.
  // `careflowUnidade` = IDUnidade no SISO que o n8n usa (lê careflow_agendamentos).
  careflow?: boolean;
  webhookCareflow?: string;
  careflowUnidade?: number;
  // Envia TAMBÉM agendamento_reagendado/agendamento_excluido no
  // webhookAgendamento (rollout de estética 2026-08-09). Unidades com n8n já
  // conectado ANTES do rollout (Anália, Dourados, Perdizes, OdontoCompany)
  // ficam sem a flag: seus fluxos esperam só o evento de criação.
  webhookTodosEventos?: boolean;
}

// Regra de convênio por nome (config.convenios). `marcadores` são os pedaços de
// texto que a clínica digita no Procedimento; o match ignora acento, caixa e
// espaço repetido, e só casa no começo do texto ou depois de um caractere que
// não é letra/dígito. A ORDEM do array é a ordem de teste: declare os
// específicos antes dos genéricos. Ver src/lib/convenio.ts.
export interface RegraConvenio {
  nome: string;
  marcadores: string[];
}

export interface Unit {
  slug: string;
  label: string;
  table: string;
  respStyle: RespStyle;
  config?: UnitConfig;
}

// Config compartilhado das 3 agendas OdontoCompany (geral + 2 unidades).
const ODONTOCOMPANY_CONFIG: UnitConfig = {
  // Primeira unidade com leitura por janela: a tabela base e as 2 views têm
  // `data_key`. As outras 26 unidades seguem baixando a tabela toda até ganharem
  // a coluna.
  janelaData: true,
  categorias: [
    "Avaliação",
    "Limpeza / Profilaxia",
    "Ortodontia (manutenção)",
    "Canal (Endodontia)",
    "Extração",
    "Implante",
    "Prótese",
    "Estética Dental",
    "Urgência",
  ],
  agendou: true,
  origem: true,
  presenca: true,
  comparecimento: true,
  criar: true,
  excluir: true,
  atendentes: true,
  // Pacote Fisio Vida replicado (2026-07-29): busca de paciente, edição de
  // data/horário (com propagação às sessões futuras da recorrência) e cadastro
  // de categorias/procedimentos pela UI. Registros são POR SLUG (painel_*),
  // então cada agenda (VH / SR / geral) tem sua própria lista.
  busca: true,
  editarData: true,
  addCategorias: true,
  addProcedimentos: true,
  // Presença -> card no funil do WTS. Fica no config COMPARTILHADO (e não por
  // unidade como os outros webhooks) porque o destino é resolvido pelo `canal`
  // que vai no payload, não pela agenda de origem. Por isso a visão geral, que
  // não tem webhook de mensagem, também sincroniza card.
  webhookPresencaCard:
    "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_odonto_presenca_card",
  // Clínica fechada 12:30-14:00 e em feriado. Vale nas 3 agendas (VH, SR e a
  // geral) porque está no config compartilhado. Sábado atende só até 11h, então
  // a janela de almoço não conflita com nada lá.
  almoco: { inicio: "12:30", fim: "14:00" },
  feriados: true,
  relatorioAgenda: true,
  canais: {
    "5515991511317": "Vila Helena",
    "5515997116967": "Santa Rosália",
  },
};

// Fase 1 Face Doctor (pilotos Dourados e Anália Franco, 2026-07-30): só
// recursos ADITIVOS de painel — busca, edição de data/hora, categorias de
// estética + cadastros pela UI (categorias/procedimentos/atendentes) e cor
// por profissional definida no próprio cadastro de atendentes. SEM criar/
// excluir/presença (Fase 2) e SEM tocar nas automações das unidades.
const FACEDOCTOR_FASE1: UnitConfig = {
  categorias: [
    "Avaliação",
    "Agendamento",
    "Botox",
    "Preenchimento",
    "Bioestimulador",
    "Laser / Lavieen",
    "Ultraformer",
    "Microagulhamento",
    "Retorno",
  ],
  busca: true,
  editarData: true,
  addCategorias: true,
  addProcedimentos: true,
  atendentes: true,
};

// Fase 2 Face Doctor (pilotos, 2026-07-30): criar/excluir agendamento pelo
// painel + "Paciente agendou?" + registro de presença/falta. Colunas de
// suporte: migração facedoctor_fase2_pilotos_dourados_analia. Sem `origem`
// (Convênio × Particular não se aplica a estética). Anália, Dourados e
// Perdizes usam ESTE config intocado — sistema já fechado e n8n conectado.
const FACEDOCTOR_FASE2: UnitConfig = {
  ...FACEDOCTOR_FASE1,
  agendou: true,
  presenca: true,
  criar: true,
  excluir: true,
};

// Pacote do rollout de estética (2026-08-09) — SÓ para as unidades novas do
// rollout: FASE2 + filtro por profissional + "excluir futuros" + eventos
// completos no webhookAgendamento (criado/reagendado/excluído). Os pilotos
// NÃO usam este config (comportamento deles permanece exatamente o anterior).
const ESTETICA_ROLLOUT: UnitConfig = {
  ...FACEDOCTOR_FASE2,
  excluirFuturos: true,
  filtroProfissional: true,
  webhookTodosEventos: true,
};
// Painéis Careflow da rede GIO: o SISO só recebe um bloco de 1h sem
// procedimento, sala nem profissional, então o painel oferece só o que o
// espelho representa (Avaliação). addCategorias desligado pelo mesmo motivo.
const CAREFLOW_GIO: UnitConfig = {
  ...ESTETICA_ROLLOUT,
  categorias: ["Avaliação"],
  addCategorias: false,
  careflow: true,
};


export const UNITS: Unit[] = [
  // Fase 3 (2026-07-30): criar pelo painel dispara confirmação por WhatsApp via
  // n8n (workflow Agendamento Inteligente da unidade); os crons de lembrete da
  // unidade agora leem o Supabase, então o que nasce/edita aqui entra no lembrete.
  { slug: "analia",                label: "Face Doctor Anália Franco",     table: "Agendamento_Analia",                 respStyle: "accented",
    config: { ...FACEDOCTOR_FASE2,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_analia" } },
  // Rollout estética (2026-08-10): cada workflow de agendamento ganhou um ramo
  // ADITIVO "Webhook Painel" (clone do padrão Anália: Linhas Painel → INSERT
  // garantia → Msg Painel → envio WTS), que entende o payload do app
  // (agendamento_criado {datas[]}; reagendado/excluído são ignorados pelo
  // gate). As URLs abaixo apontam para esses ramos. Fluxos legados intactos.
  // Anália/Dourados/Perdizes/Odonto: intocados.
  { slug: "barra",                 label: "Face Doctor Barra da Tijuca",   table: "barradatijucaclinics_agendamento",   respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_barra" } },
  { slug: "botoclinic-riomar",     label: "Botoclinic Riomar",             table: "Agendamento_BotoclinicRiomar",       respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_botoclinic_riomar" } },
  { slug: "campinas",              label: "Campinas",                      table: "Agendamento_Campinas",               respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_campinas" } },
  { slug: "campolim",              label: "Campolim",                      table: "Agendamento_Campolim",               respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_campolim" } },
  { slug: "casa-verde",            label: "Casa Verde",                    table: "Agendamento_CasaVerde",              respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_casa_verde" } },
  // DF Plaza NÃO tem automação de agenda no n8n (só a IA "df_plaza", inativa —
  // apontar pra lá injetaria eventos no fluxo da IA). Sem webhook até existir.
  { slug: "df-plaza",              label: "DF Plaza",                      table: "Agendamento_DF_Plaza",               respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT } },
  { slug: "dourados",              label: "Face Doctor Dourados",          table: "Agendamento_Dourados",               respStyle: "accented",
    config: { ...FACEDOCTOR_FASE2,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_dourados",
      // Espelho no Infosoft (2026-08-10, réplica do piloto Perdizes): criação/
      // reagendamento/exclusão refletem no ERP via "Infosoft Espelho - Dourados".
      // Torna a Categoria obrigatória no criar e liga os campos CPF/nascimento/
      // sexo/e-mail do paciente.
      infosoft: true,
      webhookInfosoft: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/infosoft_dourados",
      // SÓ Avaliação (decisão Murilo 10/08): o ilife recusa procedimento avulso
      // ("precisa estar vinculado a um Orçamento ou uma Avaliação") — então o
      // painel só oferece o que o espelho consegue agendar. addCategorias
      // desligado para ninguém readicionar procedimento pela UI.
      categorias: ["Avaliação"],
      addCategorias: false } },
  { slug: "dr-colageno",           label: "Dr. Colágeno Piracicaba",       table: "Agendamento_DrColageno_Piracicaba",  respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_dr_colageno" } },
  { slug: "dra-ligia",             label: "Dra. Lígia",                    table: "Agendamento_DraLigia",               respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_dra_ligia" } },
  { slug: "duque-de-caxias",       label: "Duque de Caxias",               table: "Agendamento_Duque de Caxias",        respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_duque_de_caxias" } },
  { slug: "elevar",                label: "Elevar",                        table: "Agendamento_Elevar",                 respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_elevar" } },
  // Emagrecentro Teresópolis (2026-09-25): unidade nova, nasceu direto na
  // arquitetura final (padrão Jundiaí) — tabela criada do zero (índice único
  // PLENO, sem legado) e workflow "Agendamento Inteligente - Emagrecentro
  // Teresópolis" lendo o Supabase. Canal é API OFICIAL (CloudAPI): confirmação
  // e lembretes saem por TEMPLATE aprovado, não por texto livre.
  { slug: "emagrecentro-teresopolis", label: "Emagrecentro Teresópolis",  table: "Agendamento_Emagrecentro_Teresopolis", respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação Gratuita",
        "Método 4 Fases",
        "Enzimas para Gordura Localizada",
        "Lipocavitação",
        "Gordura Localizada",
        "Flacidez",
        "Celulite",
        "Pós-Parto",
        "Glúteos",
        "Botox",
        "Preenchimento de Bigode Chinês",
        "Retorno",
      ],
      // Clínica não agenda em feriado (pedido de 01/10/2026). Os nacionais saem
      // de agenda-bloqueios.ts; recesso/emenda próprios a recepção cadastra pela
      // tela. A IA Lívia já respeita os mesmos dias pela RPC
      // emagrecentro_horario(s)_livre(s).
      feriados: true,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_emagrecentro_teresopolis" } },
  { slug: "estudio-mais",          label: "Estúdio Mais",                  table: "Agendamento_Estudio Mais",           respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      // PENDENTE: o ramo do painel ainda não existe neste workflow — a validação
      // do n8n bloqueia o save por 2 nós órfãos PRÉ-EXISTENTES ("Marca Cancelado
      // Supabase1" e "Filter5"). Limpar os órfãos na UI e reaplicar a receita.
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_estudio_mais" } },
  // GIO Ribeirão Pires (2026-10-14): unidade nova da rede GioLaser. Nasceu direto
  // na arquitetura final: tabela criada do zero (índice único PLENO, sem legado) e
  // workflow "Agendamento Inteligente - GIO Ribeirão Pires", clone da GIO
  // Carapicuíba. Categorias = as 22 etiquetas de procedimento criadas por API no
  // WTS da unidade (mesmo manifesto da Anália) + Avaliação/Retorno.
  { slug: "giolaser-ribeirao-pires", label: "GIO Ribeirão Pires",           table: "Agendamento_GioLaser_RibeiraoPires", respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Depilação a Laser",
        "Botox",
        "Preenchimento",
        "Bioestimulador",
        "Skinbooster",
        "Fios PDO",
        "Harmonização Facial",
        "Limpeza de Pele",
        "Hidratação Facial",
        "Peeling",
        "Microagulhamento",
        "Jato de Plasma",
        "Revitalização",
        "Laser Lavieen",
        "Laser Etherea",
        "Remoção de Tatuagem",
        "Vasinhos",
        "Criolipólise",
        "Enzima de Gordura",
        "Enzima de Flacidez",
        "Drenagem Linfática",
        "Glúteo Max",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_giolaser_ribeirao_pires" } },
  // GIO Carapicuíba (2026-10-07): unidade nova da rede GioLaser. Nasceu direto na
  // arquitetura final: tabela criada do zero (índice único PLENO, sem legado) e
  // workflow "Agendamento Inteligente - GIO Carapicuíba" (xEPC0yrCwxXOUexi), clone
  // da GIO Anália Franco. Categorias = as 13 etiquetas de procedimento que a
  // clínica criou no WTS + Avaliação/Retorno.
  { slug: "giolaser-carapicuiba", label: "GIO Carapicuíba",                 table: "Agendamento_GioLaser_Carapicuiba", respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Protocolo Rejuvenescimento",
        "Botox",
        "Bioestimulador",
        "Fios PDO",
        "Fios Filler",
        "Ultraformer",
        "Laser Lavieen",
        "Laser Etherea",
        "Laser",
        "Limpeza de Pele",
        "Microagulhamento",
        "Corporal",
        "Glúteos",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_giolaser_carapicuiba" } },
  // GIO Anália Franco (2026-09-08): unidade nova da rede GioLaser, NÃO confundir
  // com a `analia` (Face Doctor Anália Franco), que é outra clínica e outra
  // company na WTS. Nasceu direto na arquitetura final: tabela criada do zero
  // (índice único PLENO, sem legado) e workflow "Agendamento Inteligente - GIO
  // Anália Franco" (I8NBgxJmpQcdRuBh), clone do Praia Grande. Categorias = as
  // 22 etiquetas de procedimento criadas no WTS da unidade + Avaliação/Retorno.
  { slug: "giolaser-analia-franco", label: "GIO Anália Franco",             table: "Agendamento_GioLaser_AnaliaFranco", respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Depilação a Laser",
        "Botox",
        "Preenchimento",
        "Bioestimulador",
        "Skinbooster",
        "Fios PDO",
        "Harmonização Facial",
        "Limpeza de Pele",
        "Hidratação Facial",
        "Peeling",
        "Microagulhamento",
        "Jato de Plasma",
        "Revitalização",
        "Laser Lavieen",
        "Laser Etherea",
        "Remoção de Tatuagem",
        "Vasinhos",
        "Criolipólise",
        "Enzima de Gordura",
        "Enzima de Flacidez",
        "Drenagem Linfática",
        "Glúteo Max",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_giolaser_analia_franco" } },
  // Painéis Careflow da rede GIO (2026-11-29): um painel SEPARADO por unidade,
  // ao lado do painel em produção (que segue intocado). Cada um tem tabela
  // própria (clone vazio + colunas careflow_*) e workflow n8n "Careflow Espelho
  // - <unidade>" travado no IDUnidade dela no SISO: o que nasce aqui é gravado
  // no SISO (pré-cadastro por nome + telefone, IdOrigem 228). Sem
  // webhookAgendamento: daqui não sai confirmação nem lembrete para paciente.
  { slug: "giolaser-analia-franco-careflow", label: "GIO Anália Franco · Careflow", table: "Agendamento_GioLaser_AnaliaFranco_Careflow", respStyle: "accented",
    config: { ...CAREFLOW_GIO, careflowUnidade: 1247, webhookCareflow: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/careflow_giolaser_analia_franco" } }, // n8n HLjlvTqdFcI6DPrI
  { slug: "giolaser-praia-grande-careflow", label: "GIO Praia Grande · Careflow", table: "Agendamento_GioLaser_PraiaGrande_Careflow", respStyle: "accented",
    config: { ...CAREFLOW_GIO, careflowUnidade: 692, webhookCareflow: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/careflow_giolaser_praia_grande" } }, // n8n Bl8wU9RXr7mbkW19
  { slug: "giolaser-carapicuiba-careflow", label: "GIO Carapicuíba · Careflow", table: "Agendamento_GioLaser_Carapicuiba_Careflow", respStyle: "accented",
    config: { ...CAREFLOW_GIO, careflowUnidade: 1085, webhookCareflow: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/careflow_giolaser_carapicuiba" } }, // n8n Ynn8YAHT3UHYIuoq
  { slug: "giolaser-ribeirao-pires-careflow", label: "GIO Ribeirão Pires · Careflow", table: "Agendamento_GioLaser_RibeiraoPires_Careflow", respStyle: "accented",
    config: { ...CAREFLOW_GIO, careflowUnidade: 1084, webhookCareflow: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/careflow_giolaser_ribeirao_pires" } }, // n8n FoQsQp8Sp8FL1rV5
  // GioLaser Praia Grande (2026-08-25): unidade nova, nasceu direto na
  // arquitetura final (padrão Jundiaí) — tabela criada do zero (índice único
  // PLENO, sem legado) e workflow "Agendamento Inteligente - GioLaser Praia
  // Grande" (bipbUXc7cAQsVh3Y) lendo o Supabase. HOF estilo Face Doctor +
  // depilação a laser; categorias = set curado da rede FD trocando Lavieen
  // por Depilação a Laser.
  { slug: "giolaser-praia-grande", label: "GioLaser Praia Grande",         table: "Agendamento_GioLaser_PraiaGrande",   respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Depilação a Laser",
        "Botox",
        "Preenchimento Facial",
        "Preenchimento Labial",
        "Bioestimulador",
        "Skinbooster",
        "Microagulhamento",
        "Peeling",
        "Limpeza de Pele",
        "Ultraformer",
        "Fios de PDO",
        "Enzimas",
        "Lipo de Papada",
        "Harmonização Facial",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_giolaser_praia_grande" } },
  { slug: "harmonize",             label: "Harmonize",                     table: "Agendamento_Harmonize",              respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      // Ramo instalado, mas o token WTS da unidade retornou 401 (vencido) —
      // renovar o token e atualizar nos nós de envio para a mensagem sair.
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_harmonize" } },
  { slug: "ibirapuera",            label: "Ibirapuera",                    table: "Agendamento_Ibirapuera",             respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_ibirapuera" } },
  { slug: "itupeva",               label: "Face Doctor Itupeva",           table: "itupevaclinics_agendamento",         respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_itupeva" } },
  // FD Jundiaí (2026-08-18): unidade nova, nasceu direto na arquitetura final —
  // tabela criada do zero (índice único PLENO, sem legado) e workflow
  // "Agendamento Inteligente - Jundiaí" (c439iWYeHzuxDLA1) já lendo o Supabase.
  // Categorias = o set de procedimentos curado da rede FD, o mesmo que subiu
  // como etiqueta no WTS da unidade.
  { slug: "jundiai",               label: "Face Doctor Jundiaí",           table: "Agendamento_Jundiai",                respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Botox",
        "Preenchimento Facial",
        "Preenchimento Labial",
        "Bioestimulador",
        "Skinbooster",
        "Microagulhamento",
        "Peeling",
        "Limpeza de Pele",
        "Laser Lavieen",
        "Ultraformer",
        "Fios de PDO",
        "Enzimas",
        "Lipo de Papada",
        "Harmonização Facial",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_jundiai" } },
  { slug: "londrina",              label: "Face Doctor Londrina",          table: "Agendamento_Londrina",               respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_londrina" } },
  { slug: "macae",                 label: "Face Doctor Macaé",             table: "Agendamento_Macae",                  respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_macae" } },
  // FD Niterói (2026-10-07): unidade nova no padrão Jundiaí — tabela criada do
  // zero (índice único PLENO, sem legado) e workflow "Agendamento Inteligente -
  // FD Niterói" (clone do Jundiaí), INATIVO até a conta ganhar canal WhatsApp.
  // Categorias = mesmo set curado da rede FD usado em Jundiaí.
  { slug: "niteroi",               label: "Face Doctor Niterói",           table: "Agendamento_Niteroi",                respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Botox",
        "Preenchimento Facial",
        "Preenchimento Labial",
        "Bioestimulador",
        "Skinbooster",
        "Microagulhamento",
        "Peeling",
        "Limpeza de Pele",
        "Laser Lavieen",
        "Ultraformer",
        "Fios de PDO",
        "Enzimas",
        "Lipo de Papada",
        "Harmonização Facial",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_niteroi" } },
  // Fase 2+3 direto (2026-08-05): Perdizes nasceu do zero já na arquitetura
  // final — painel completo + confirmação/lembretes n8n lendo o Supabase
  // (workflow Agendamento Inteligente - Perdizes). Agenda alimentada SÓ pelo
  // painel (sem webhook de entrada do WTS, decisão do usuário).
  { slug: "perdizes",              label: "Face Doctor Perdizes",          table: "Agendamento_Perdizes",               respStyle: "accented",
    config: { ...FACEDOCTOR_FASE2,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_perdizes",
      // Espelho no Infosoft (piloto): criação/reagendamento/exclusão refletem
      // no ERP via workflow "Infosoft Espelho - Perdizes".
      infosoft: true,
      webhookInfosoft: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/infosoft_perdizes",
      // SÓ Avaliação (decisão Murilo 10/08) — mesmo motivo de Dourados: o ilife
      // não agenda procedimento avulso pela API.
      categorias: ["Avaliação"],
      addCategorias: false } },
  // FD Ponta Negra (2026-10-28): Manaus, UTC-4. Tabela nova com índice único
  // pleno e workflow "Agendamento Inteligente - FD Ponta Negra" em America/Manaus.
  // Categorias = set da rede FD sem Laser Lavieen (a clínica não tem o aparelho).
  { slug: "ponta-negra",           label: "Face Doctor Ponta Negra",       table: "Agendamento_PontaNegra",             respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Botox",
        "Preenchimento Facial",
        "Preenchimento Labial",
        "Bioestimulador",
        "Skinbooster",
        "Microagulhamento",
        "Peeling",
        "Limpeza de Pele",
        "Ultraformer",
        "Fios de PDO",
        "Enzimas",
        "Lipo de Papada",
        "Harmonização Facial",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_pontanegra" } },
  // FD Porto Alegre (2026-11-07): tabela nova com índice único pleno e workflow
  // "Agendamento Inteligente - FD Porto Alegre" (qfTMPJ1iGrnAS4ez), clone da
  // Ponta Negra em America/Sao_Paulo. Categorias = set completo da rede FD.
  { slug: "porto-alegre",          label: "Face Doctor Porto Alegre",      table: "Agendamento_PortoAlegre",            respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Botox",
        "Preenchimento Facial",
        "Preenchimento Labial",
        "Bioestimulador",
        "Skinbooster",
        "Microagulhamento",
        "Peeling",
        "Limpeza de Pele",
        "Laser Lavieen",
        "Ultraformer",
        "Fios de PDO",
        "Enzimas",
        "Lipo de Papada",
        "Harmonização Facial",
        "Rinomodelação",
        "Capilar",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_portoalegre" } },
  { slug: "recreio",              label: "Recreio dos Bandeirantes",      table: "Agendamento_Recreiodosbandeirantes", respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_recreio" } },
  // Smile Skin NÃO tem automação de agenda no n8n (só a IA "smile_skin_of" —
  // apontar pra lá injetaria eventos no fluxo da IA). Sem webhook até existir.
  { slug: "smile-skin",            label: "Smile Skin",                    table: "Agendamento_Smile Skin",             respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT } },
  // Path "painel_agendamento_vanda" de propósito: "painel_vanda" pertence ao
  // workflow de CRM "Painel Vanda" (outro sistema).
  { slug: "vanda",                 label: "Vanda Santos",                  table: "Agendamento_Vanda",                  respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_agendamento_vanda" } },
  { slug: "vila-leopoldina",       label: "Vila Leopoldina",               table: "Agendamento_VilaLeopoldina",         respStyle: "ascii",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_fd_vila_leopoldina" } },
  { slug: "botoclinic-aracatuba",  label: "Botoclinic Araçatuba",          table: "Agendamento_botoclinic_araçatuba",   respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_botoclinic_aracatuba" } },
  { slug: "botoclinic-sao-carlos", label: "Botoclinic São Carlos",         table: "Agendamento_botoclinic_são_carlos",  respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_botoclinic_sao_carlos" } },
  // EF Harmony fica FORA do rollout de estética: a agenda nasce no Clinicorp e
  // o painel lê uma VIEW filtrada — criar/editar aqui não refletiria no ERP.
  { slug: "ef-harmony",            label: "EF Harmony",                    table: "vw_agendamento_ef_harmony",          respStyle: "accented" },
  { slug: "ladydai",               label: "Lady Dai",                      table: "Agendamento_ladydai",                respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_ladydai" } },
  { slug: "fisio-vida",            label: "Fisio Vida",                    table: "Agendamento_Fisio_Vida",             respStyle: "ascii",
    config: {
      categorias: [
        "Avaliação",
        "Atividade Reflexa",
        "RPG",
        "Pilates",
        "Reabilitação Perineal",
        "Terapia Neural",
        "Reabilitação Osteomuscular",
        "Atendimento Domiciliar",
      ],
      agendou: true,
      origem: true,
      presenca: true,
      // Convênio por nome (pedido da Nice, 14/10/2026: "preciso dos dados que
      // constam da agenda, por convênio Cabergs, Afisvec, Banco Central,
      // Particulares"). A clínica não tem campo de convênio; o nome está
      // digitado no Procedimento, com as grafias do catálogo dela
      // (painel_procedimentos): prefixo "C-" = Cabergs, "BC" = Banco Central,
      // "P -"/"Pro4" = particular. "cabers" é erro de digitação recorrente na
      // base. A ordem importa: Cabergs ("c-") é o marcador mais genérico.
      convenios: [
        { nome: "AFISVEC", marcadores: ["afisvec"] },
        { nome: "Banco Central", marcadores: ["banco central", "bc ", "bc5000"] },
        { nome: "Cabergs", marcadores: ["cabergs", "cabers", "c-"] },
        { nome: "Particular", marcadores: ["particular", "p - ", "pro4"] },
      ],
      criar: true,
      excluir: true,
      excluirFuturos: true,
      atendentes: true,
      nameCol: "Noem",
      phoneCol: "Telefone",
      busca: true,
      filtroProfissional: true,
      // Pedido da Nice (19/11/2026): "somente um nome dos profissionais".
      // Base padronizada para 8 nomes (Ana Carolina -> "Ana Almeida") e o
      // campo virou lista fechada do cadastro de atendentes.
      profissionaisFechados: true,
      // Conferência do relatório (19/11/2026): Valor, Agendou e
      // Responsavel_Agendamento vazios em ~100% da base; os blocos que
      // dependiam deles só mostravam R$ 0,00 e 0%.
      relatorioClinico: true,
      editarData: true,
      editarTelefone: true,
      addCategorias: true,
      addProcedimentos: true,
      // Clínica fechada em feriado (pedido de 10/11/2026: "feriado ficava em
      // branco e o agendamento seguia na data seguinte"; o 02/11 entrou na
      // agenda e o paciente recebeu lembrete). Nacionais saem de
      // agenda-bloqueios.ts; os de Porto Alegre/RS (Navegantes, Corpus Christi,
      // Farroupilha) estão em painel_feriados e a recepção pode somar pela tela.
      // Na recorrência a data é pulada e a série completa o nº de sessões.
      feriados: true,
      // Status do lembrete (véspera / no dia) no modal: o n8n grava "Enviado
      // dd/MM HH:mm" ou "Falhou: motivo" nas colunas "1 Dia antes"/"No dia"
      // (pedido de 11/11/2026: "foram enviados menos de 20").
      mostrarLembretes: true,
      // Relatório por paciente na aba Relatórios (pedido da Nice, 09/11/2026).
      relatorioPaciente: true,
      // Cores pedidas pela clínica (2026-07-28). A tabela guarda o nome completo
      // ("Nice oliveira", "Pedro Igo Lopes Ribeiro"...), o match é por prefixo.
      cores: {
        Nice: "vermelho",
        Elis: "amarelo",
        Lenisa: "roxo",
        Pedro: "azul",
        Pietra: "verde",
      },
    } },
  { slug: "campo-belo",            label: "Campo Belo",                    table: "Agendamento_Campo_Belo",             respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_campo_belo",
      // Espelho no Infosoft (2026-09-18, franquia 8): criar/reagendar/excluir
      // pelo painel reflete no ilife via "Infosoft Espelho - Campo Belo"
      // (n8n nSZTiYotYuGvavEy). Canario validado: autorizacao criada e
      // cancelada no ERP, horario liberado.
      infosoft: true,
      webhookInfosoft: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/infosoft_campo_belo",
      // SO Avaliacao, mesmo motivo de Dourados e Perdizes: o ilife recusa
      // procedimento avulso pela API (precisa de Orcamento ou Avaliacao).
      categorias: ["Avaliação"],
      addCategorias: false } },
  // OdontoCompany: rede odontológica (franquia). Mesmo layout das clínicas de
  // estética; só as categorias do "Tipo" viram procedimentos dentários e a
  // Origem (Convênio/Particular) importa mais aqui (odonto popular).
  // Uma conta, 2 unidades físicas: as agendas por unidade leem VIEWS filtradas
  // pela coluna "Canal" (número WhatsApp da unidade) sobre a MESMA tabela.
  // A view tem DEFAULT em "Canal", então criar pelo painel já marca a unidade.
  // "odontocompany" (tabela crua) = visão geral com tudo, inclusive Canal null.
  { slug: "odontocompany",         label: "OdontoCompany (geral)",         table: "Agendamento_odontocompany",          respStyle: "accented",
    config: ODONTOCOMPANY_CONFIG },
  // Webhooks n8n (workflow HmFP6yiOmuPRw5YJ): agendamento criado no painel ->
  // confirmação pelo canal da unidade; presença registrada -> NPS ou msg de falta.
  // A visão geral NÃO tem webhooks de propósito (linha sem canal definido).
  { slug: "odontocompany-vila-helena", label: "OdontoCompany Vila Helena", table: "vw_agendamento_odonto_vila_helena",  respStyle: "accented",
    config: {
      ...ODONTOCOMPANY_CONFIG,
      // Vila Helena atende mais de um paciente no mesmo horário — sem trava.
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_odonto_agendamento_vh",
      webhookPresenca: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_odonto_presenca",
    } },
  { slug: "odontocompany-santa-rosalia", label: "OdontoCompany Santa Rosália", table: "vw_agendamento_odonto_santa_rosalia", respStyle: "accented",
    config: {
      ...ODONTOCOMPANY_CONFIG,
      // Só a Santa Rosália trabalha com 1 paciente por horário (18/08). A trava
      // vale no painel; agendamento criado pela automação do WhatsApp não passa
      // por aqui e ainda consegue duplicar o horário.
      horarioUnico: true,
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_odonto_agendamento_sr",
      webhookPresenca: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_odonto_presenca",
    } },
  // Clínica Virtuosa Londrina (2026-08-13): cliente novo, nasceu direto na
  // arquitetura final — tabela criada do zero (índice único PLENO, sem legado)
  // e workflow "Agendamento Inteligente - Virtuosa" já lendo o Supabase.
  // Categorias = os procedimentos que a própria clínica etiqueta no WTS.
  { slug: "virtuosa",              label: "Clínica Virtuosa Londrina",     table: "Agendamento_Virtuosa",               respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Botox",
        "Harmonização Facial",
        "Preenchimento Labial",
        "Preenchimento Glúteo",
        "Preenchimento de Bigode Chinês",
        "Depilação a Laser",
        "Enzimas de Emagrecimento",
        "Mini Lipo",
        "Protocolo das Famosas",
        "Retorno",
      ],
      // Especialistas que atendem hoje no WTS; o resto entra pelo cadastro de
      // atendentes na UI, que também define a cor.
      cores: {
        "Flávia": "roxo",
        "Milla": "rosa",
      },
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_virtuosa" } },
  // Clínica Virtuosa Apucarana (2026-09-04): MESMA FRANQUIA da Virtuosa
  // Londrina, conta WTS separada (company fad6d965-...). Estrutura duplicada da
  // irmã: mesma tabela-modelo, mesmo workflow, mesmas categorias. Sem `cores`
  // porque as especialistas da unidade ainda não foram informadas — entram pelo
  // cadastro de atendentes na UI, que já define a cor.
  { slug: "virtuosa-apucarana",    label: "Clínica Virtuosa Apucarana",    table: "Agendamento_Virtuosa_Apucarana",     respStyle: "accented",
    config: { ...ESTETICA_ROLLOUT,
      categorias: [
        "Avaliação",
        "Botox",
        "Harmonização Facial",
        "Preenchimento Labial",
        "Preenchimento Glúteo",
        "Preenchimento de Bigode Chinês",
        "Depilação a Laser",
        "Enzimas de Emagrecimento",
        "Mini Lipo",
        "Protocolo das Famosas",
        "Retorno",
      ],
      webhookAgendamento: "https://aios-n8n-webhook.yspmhc.easypanel.host/webhook/painel_virtuosa_apucarana" } },
];

export function getUnitBySlug(slug: string | undefined): Unit | undefined {
  if (!slug) return undefined;
  return UNITS.find((u) => u.slug === slug);
}

// Resolve uma unidade pelo hostname (subdomínio por cliente). Suporta:
//   - <slug>.<dominio>            ex: macae.agenda.aios.com
//   - agendamento-<slug>.vercel.app  (aliases .vercel.app por unidade)
// Retorna undefined nos hosts "raiz" (apex, www, o domínio compartilhado,
// localhost) — nesses casos a rota "/" mostra a landing com todas as unidades.
export function getUnitByHost(hostname: string | undefined): Unit | undefined {
  if (!hostname) return undefined;
  const host = hostname.toLowerCase();
  if (
    host === "agendamentos-aios.vercel.app" ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.split(".")[0] === "www"
  ) {
    return undefined;
  }
  const first = host.split(".")[0];
  const candidate = first.startsWith("agendamento-") ? first.slice("agendamento-".length) : first;
  return getUnitBySlug(candidate);
}
