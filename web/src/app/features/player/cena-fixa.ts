import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/** Barra fixa do topo do player (.focus-top) e do rodapé (Continuar), mais uma folga. */
const TOPO = 64;
const RODAPE = 88;
const FOLGA = 16;

/** Topo do sticky: gruda logo abaixo da barra do topo se a cena cabe na janela; senão, gruda pelo pé, acima do rodapé. */
export function topoDaCena(alturaJanela: number, alturaCena: number): number {
  return Math.min(TOPO + FOLGA, alturaJanela - RODAPE - alturaCena);
}

/**
 * Cena da tela visual que acompanha a rolagem do texto (position: sticky, no CSS do computador).
 * Quando a cena é mais alta que a janela, gruda pelo pé, para o fim dela nunca ficar escondido
 * (regra "nada cortado": a pessoa rola e vê a cena inteira).
 */
@Directive({ selector: '[tdCenaFixa]' })
export class CenaFixa {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    const ajustar = (): void => {
      el.style.top = `${topoDaCena(window.innerHeight, el.offsetHeight)}px`;
    };
    afterNextRender(() => {
      ajustar();
      const obs = new ResizeObserver(ajustar);
      obs.observe(el);
      window.addEventListener('resize', ajustar);
      destroy.onDestroy(() => {
        obs.disconnect();
        window.removeEventListener('resize', ajustar);
      });
    });
  }
}
