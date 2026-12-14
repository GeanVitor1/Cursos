// Espelho de SharedKernel/Autorizacao/Roles.cs. Um teste de arquitetura (.NET) confere que os dois são iguais.
// No front as roles só escondem menus e telas; quem decide é a API (PLANO-TECNICO 2.5 e 3.6).
export const Roles = {
  TrilhaEstudar: 'trilha:estudar',
  CatalogoVitrine: 'catalogo:vitrine',
  EquipeVer: 'equipe:ver',
  EquipeAtribuirTrilhas: 'equipe:atribuir-trilhas',
  EquipeTempoUso: 'equipe:tempo-uso',
  RelatoriosSetor: 'relatorios:setor',
  RelatoriosEmpresa: 'relatorios:empresa',
  CatalogoGerenciar: 'catalogo:gerenciar',
  PlataformaAdministrar: 'plataforma:administrar',
} as const;

export type Role = (typeof Roles)[keyof typeof Roles];
