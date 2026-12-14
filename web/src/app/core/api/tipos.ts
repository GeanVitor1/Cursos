// Atalhos para os tipos gerados do contrato OpenAPI da API (npm run api:gerar).
import type { components } from './schema';

type S = components['schemas'];
export type UsuarioSessao = S['UsuarioSessaoDto'];
export type Perfil = S['PerfilDto'];
export type SessaoAtiva = S['SessaoAtivaDto'];
export type SessoesEncerradas = S['SessoesEncerradasDto'];
export type Setor = S['SetorDto'];
export type Vinculo = S['VinculoDto'];
export type PessoaResumo = S['PessoaResumoDto'];
export type PessoaDetalhe = S['PessoaDetalheDto'];
export type PaginaPessoas = S['PaginaOfPessoaResumoDto'];
export type ResultadoSincronizacao = S['ResultadoSincronizacao'];
export type Liberacao = S['LiberacaoDto'];
export type SetorLiberacao = S['SetorLiberacaoDto'];

// Fase 2: aprendizagem, atribuições, catálogo, notificações.
export type Hoje = S['HojeDto'];
export type Continuar = S['ContinuarDto'];
export type AtribuicaoResumo = S['AtribuicaoResumoDto'];
export type TrilhaDetalhe = S['TrilhaDetalheDto'];
export type CursoNaTrilha = S['CursoNaTrilhaDto'];
export type CursoPlayer = S['CursoPlayerDto'];
export type TelaPlayer = S['TelaPlayerDto'];
export type TelaConteudo = S['TelaConteudoDto'];
export type Resposta = S['RespostaDto'];
export type Avanco = S['AvancoDto'];
export type Conclusao = S['ConclusaoDto'];
export type SituacaoAtribuicao = S['SituacaoAtribuicao'];
export type SituacaoCurso = S['SituacaoCurso'];
export type OrigemAtribuicao = S['OrigemAtribuicao'];
export type AtribuicaoEquipe = S['AtribuicaoEquipeDto'];
export type TrilhaParaAtribuir = S['TrilhaParaAtribuirDto'];
export type NovaAtribuicao = S['NovaAtribuicaoDto'];
export type PedidoRefazer = S['PedidoRefazerDto'];
export type CursoGestao = S['CursoGestaoDto'];
export type TrilhaGestao = S['TrilhaGestaoDto'];
export type Importacao = S['ImportacaoDto'];
export type Notificacao = S['NotificacaoDto'];
export type CaixaNotificacoes = S['CaixaNotificacoesDto'];
export type PreferenciasNotificacao = S['PreferenciasNotificacaoDto'];
export type ContagemNaoLidas = S['ContagemNaoLidasDto'];

// Fase 3: provas, simulações, competências e painel do gestor.
export type Prova = S['ProvaDto'];
export type TentativaResumo = S['TentativaResumoDto'];
export type TentativaProva = S['TentativaProvaDto'];
export type QuestaoProva = S['QuestaoProvaDto'];
export type ResultadoProva = S['ResultadoProvaDto'];
export type TopicoRevisar = S['TopicoRevisarDto'];
export type VerificacaoMarcacao = S['VerificacaoMarcacaoDto'];
export type Dica = S['DicaDto'];
export type DecisaoCorrigida = S['DecisaoCorrigidaDto'];
export type ResultadoSimulacao = S['ResultadoSimulacaoDto'];
export type ItemResultado = S['ItemResultadoDto'];
export type ModoSimulacao = S['ModoSimulacao'];
export type SituacaoItem = S['SituacaoItem'];
export type CompetenciaPessoa = S['CompetenciaPessoaDto'];
export type NivelCompetencia = S['NivelDto'];
export type PainelPessoa = S['PainelPessoaDto'];
export type PaginaPainel = S['PaginaOfPainelPessoaDto'];
export type ResultadosPessoa = S['ResultadosPessoaDto'];
export type ProvaPessoa = S['ProvaPessoaDto'];
export type SimulacaoPessoa = S['SimulacaoPessoaDto'];
export type TempoUsoPessoa = S['TempoUsoPessoaDto'];

// Fase 4: explorar o catálogo (sem aprovação) e visão completa do gestor.
export type VitrineTrilha = S['VitrineTrilhaDto'];
export type AtencaoEquipe = S['AtencaoEquipeDto'];
export type AtencaoPessoa = S['AtencaoPessoaDto'];
export type TipoAtencao = S['TipoAtencao'];
export type TempoUsoEquipe = S['TempoUsoEquipeDto'];
export type CursoComAtividade = S['CursoComAtividadeDto'];
export type RaioX = S['RaioXDto'];
export type TelaRaioX = S['TelaRaioXDto'];
export type QuestaoRaioX = S['QuestaoRaioXDto'];
export type MatrizEquipe = S['MatrizEquipeDto'];

// Lições e atividades (exercícios corrigidos no servidor).
export type AtividadeEstado = S['AtividadeEstadoDto'];
export type Licao = S['LicaoDto'];
export type SituacaoLicao = S['SituacaoLicao'];

// Fase 5: engajamento (XP, nível, missão, ritmo, conquistas e certificados).
export type ResumoEngajamento = S['ResumoEngajamentoDto'];
export type NivelXp = S['NivelXpDto'];
export type Missao = S['MissaoDto'];
export type Ritmo = S['RitmoDto'];
export type Conquista = S['ConquistaDto'];
export type Crescimento = S['CrescimentoDto'];
export type Marco = S['MarcoDto'];
export type Certificado = S['CertificadoDto'];
export type ConquistasPessoa = S['ConquistasDto'];
export type RecompensaCurso = S['RecompensaCursoDto'];
export type VerificacaoCertificado = S['VerificacaoCertificadoDto'];

// Formações (antes "trilhas" na interface), cursos avulsos e padrões obrigatórios por setor e por role.
export type CursoAvulso = S['CursoAvulsoDto'];
export type CursoParaAtribuir = S['CursoParaAtribuirDto'];
export type Padrao = S['PadraoDto'];
export type NovoPadrao = S['NovoPadraoDto'];
export type PadroesRoles = S['PadroesRolesDto'];

// Setores e acessos (Administração)
export type SetorGestao = S['SetorGestaoDto'];
export type ArvoreGestao = S['ArvoreGestaoDto'];
export type MembroSetor = S['MembroSetorDto'];
export type PessoaBusca = S['PessoaBuscaDto'];
export type AcessosPessoa = S['AcessosPessoaDto'];

// Fase 6: relatórios da empresa (visão executiva).
export type RelatorioEmpresa = S['RelatorioEmpresaDto'];
export type IndicadoresEmpresa = S['IndicadoresEmpresaDto'];
export type UnidadeRelatorio = S['UnidadeRelatorioDto'];
export type FormacaoRelatorio = S['FormacaoRelatorioDto'];
export type CompetenciaRelatorio = S['CompetenciaRelatorioDto'];
