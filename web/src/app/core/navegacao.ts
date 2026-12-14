export interface ItemMenu {
  readonly id: string;
  readonly rotulo: string;
  readonly icone: string;
  readonly rota: string;
  /** Rótulo curto da barra inferior no celular; sem ele, o item só aparece no menu lateral. */
  readonly celular?: string;
}

/** Menu do site. */
export const MENU: readonly ItemMenu[] = [
  { id: 'hoje', rotulo: 'Início', icone: 'sun', rota: '/inicio', celular: 'Início' },
  { id: 'academia', rotulo: 'Meus cursos', icone: 'book-open', rota: '/meus-cursos', celular: 'Cursos' },
  { id: 'explorar', rotulo: 'Catálogo de cursos', icone: 'compass', rota: '/cursos', celular: 'Catálogo' },
  { id: 'crescimento', rotulo: 'Meu progresso', icone: 'trending-up', rota: '/meu-progresso', celular: 'Progresso' },
  { id: 'conquistas', rotulo: 'Conquistas', icone: 'trophy', rota: '/certificados' },
  { id: 'perfil', rotulo: 'Meu perfil', icone: 'user', rota: '/perfil' },
];

/** Primeira tela do site. */
export const TELA_INICIAL = '/inicio';
