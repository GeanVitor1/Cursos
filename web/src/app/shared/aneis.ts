import { ChangeDetectionStrategy, Component } from '@angular/core';

interface Anel {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly sw: number;
  readonly op: number;
  readonly atraso: string;
  readonly externo: boolean;
  readonly acento?: { readonly dash: string; readonly offset: number; readonly atraso: string };
}

const RAIOS = [24, 41, 55, 74, 96, 111, 133, 158, 184];

/** Anéis animados da tela de entrada (portados de js/screens/entrada.js). Estilos via CSSOM: compatível com a CSP. */
function calcular(): { aneis: Anel[]; miolo: { x: number; y: number } } {
  const n = RAIOS.length;
  const aneis = RAIOS.map((r, i): Anel => {
    const off = (n - i) * 1.6;
    return {
      x: 200 + off * 0.8,
      y: 200 - off * 0.6,
      r,
      sw: 1 + (i % 4 === 1 ? 1.2 : i % 3 === 0 ? 0.6 : 0.2),
      op: 0.25 + 0.75 * (i / (n - 1)),
      atraso: `${i * 90}ms`,
      externo: i === n - 1,
      acento:
        i === 4 || i === 6
          ? { dash: i === 4 ? '18 82' : '9 91', offset: i === 4 ? -12 : -58, atraso: `${i * 90 + 600}ms` }
          : undefined,
    };
  });
  return { aneis, miolo: { x: 200 + n * 1.6 * 0.8, y: 200 - n * 1.6 * 0.6 } };
}

@Component({
  selector: 'td-aneis',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: contents; }`,
  template: `
    <svg class="hero-rings" width="460" height="460" viewBox="0 0 400 400" aria-hidden="true">
      <g class="hr-rot">
        @for (a of desenho.aneis; track a.r) {
          <circle [attr.cx]="a.x" [attr.cy]="a.y" [attr.r]="a.r" stroke="currentColor" [attr.stroke-width]="a.sw" fill="none"
            pathLength="100" class="hr-ring" [class.hr-grow]="a.externo" [style.opacity]="a.op" [style.animation-delay]="a.atraso"
            [attr.transform]="'rotate(-90 ' + a.x + ' ' + a.y + ')'" />
          @if (a.acento; as ac) {
            <circle [attr.cx]="a.x" [attr.cy]="a.y" [attr.r]="a.r" stroke="var(--copper)" [attr.stroke-width]="a.sw + 0.6" fill="none"
              pathLength="100" [attr.stroke-dasharray]="ac.dash" [attr.stroke-dashoffset]="ac.offset" class="hr-accent"
              [style.animation-delay]="ac.atraso" [attr.transform]="'rotate(-90 ' + a.x + ' ' + a.y + ')'" />
          }
        }
        <circle [attr.cx]="desenho.miolo.x" [attr.cy]="desenho.miolo.y" r="11" fill="var(--copper)" class="hr-pith" />
      </g>
    </svg>
  `,
})
export class Aneis {
  protected readonly desenho = calcular();
}
