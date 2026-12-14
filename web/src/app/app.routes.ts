import { inject, isDevMode } from '@angular/core';
import type { Routes } from '@angular/router';
import { TELA_INICIAL } from './core/navegacao';
import { Sessao } from './core/sessao';

const T = (titulo: string) => `${titulo} · Cursos`;

export const routes: Routes = [
  // Galeria de cenas das aulas: só em desenvolvimento (ng serve). Em produção a rota não existe.
  {
    path: 'dev/visuais',
    canMatch: [() => isDevMode()],
    title: 'Galeria de cenas · dev',
    loadComponent: () => import('./features/visuais/galeria'),
  },
  // Coleta das falas da narração por voz (web/scripts/narracao/LEIAME.md).
  {
    path: 'dev/narracoes',
    canMatch: [() => isDevMode()],
    title: 'Coleta das falas da narração · dev',
    loadComponent: () => import('./features/visuais/coleta-narracoes'),
  },
  {
    path: 'dev/confirmar',
    canMatch: [() => isDevMode()],
    title: 'Diálogo de confirmação · dev',
    loadComponent: () => import('./features/visuais/confirmar-demo'),
  },
  // Player e conclusão em modo foco, fora do shell (sem menu), pensados para o celular.
  { path: 'aprender/:cursoId', title: T('Curso'), loadComponent: () => import('./features/player/player') },
  { path: 'aprender/:cursoId/prova', title: T('Prova'), loadComponent: () => import('./features/player/prova') },
  { path: 'aprender/:cursoId/conclusao', title: T('Curso concluído'), loadComponent: () => import('./features/player/conclusao') },
  {
    path: '',
    // O shell mostra o nome do estudante: carrega a sessão local antes.
    canMatch: [() => inject(Sessao).carregar().then(() => true)],
    loadComponent: () => import('./layout/shell'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: TELA_INICIAL },
      { path: 'inicio', title: T('Início'), loadComponent: () => import('./features/hoje/hoje') },
      { path: 'meus-cursos', title: T('Meus cursos'), loadComponent: () => import('./features/academia/academia') },
      { path: 'cursos', title: T('Catálogo'), loadComponent: () => import('./features/explorar/explorar') },
      { path: 'trilhas/:id', title: T('Formação'), loadComponent: () => import('./features/trilha/trilha') },
      { path: 'meu-progresso', title: T('Meu progresso'), loadComponent: () => import('./features/crescimento/crescimento') },
      { path: 'certificados', title: T('Conquistas'), loadComponent: () => import('./features/conquistas/conquistas') },
      { path: 'perfil', title: T('Meu perfil'), loadComponent: () => import('./features/perfil/perfil') },
      { path: '**', title: T('Página não encontrada'), loadComponent: () => import('./features/erros/nao-encontrado') },
    ],
  },
];
