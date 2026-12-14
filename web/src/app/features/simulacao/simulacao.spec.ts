import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { SimulacaoPublica } from '../../core/conteudo';
import { Simulacao } from './simulacao';

const SIM: SimulacaoPublica = {
  tipo: 'inspecao',
  titulo: 'Placa',
  minutos: 5,
  palco: { cenario: 'placa', largura: 800, altura: 560, area: [30, 30, 770, 530], lupa: [2, 3, 4], foraDaArea: 'Marque sobre a placa.' },
  permitirCaixa: false,
  classes: [
    { id: 'ponte', titulo: 'Ponte', curto: 'Ponte', aceitavel: false },
    { id: 'ok', titulo: 'Aceitável', curto: 'Aceitável', aceitavel: true },
  ],
  criterios: [],
  totalDefeitos: 1,
  notaMinima: 70,
  decisao: null,
};

describe('Simulação (motor de inspeção)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function montar() {
    const f = TestBed.createComponent(Simulacao);
    f.componentRef.setInput('cursoId', 'c1');
    f.componentRef.setInput('tela', 3);
    f.componentRef.setInput('sim', SIM);
    f.detectChanges();
    return f;
  }

  function tocar(el: HTMLElement, x: number, y: number): void {
    // Palco de 800×560 px na tela: coordenadas da tela = coordenadas do desenho.
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 560, right: 800, bottom: 560, x: 0, y: 0, toJSON: () => ({}) });
    for (const tipo of ['pointerdown', 'pointerup']) {
      const e = new MouseEvent(tipo, { clientX: x, clientY: y, bubbles: true }) as MouseEvent & { pointerId: number; pointerType: string };
      Object.assign(e, { pointerId: 1, pointerType: 'touch' });
      el.dispatchEvent(e);
    }
  }

  it('modo avaliação: marca, classifica e entrega sem mandar nada antes', async () => {
    const f = montar();
    const raiz: HTMLElement = f.nativeElement;
    (raiz.querySelector('[data-acao="modo-avaliacao"]') as HTMLButtonElement).click();
    f.detectChanges();

    const palco = raiz.querySelector('.ins-board') as HTMLElement;
    tocar(palco, 556, 142);
    f.detectChanges();
    expect(raiz.querySelectorAll('.ins-pin').length).toBe(1);

    (Array.from(raiz.querySelectorAll('.ins-cl')).find((b) => b.textContent?.includes('Ponte')) as HTMLButtonElement).click();
    f.detectChanges();
    http.expectNone(() => true);

    (raiz.querySelector('[data-acao="terminar-inspecao"]') as HTMLButtonElement).click();
    const req = http.expectOne('/api/v1/avaliacao/cursos/c1/simulacoes/3/tentativas');
    expect(req.request.body.modo).toBe('Avaliacao');
    expect(req.request.body.marcacoes).toEqual([{ x: 556, y: 142, l: null, a: null, classe: 'ponte' }]);
    let aprovada = false;
    f.componentInstance.aprovada.subscribe(() => (aprovada = true));
    req.flush({
      tentativaId: 't', modo: 'Avaliacao', nota: 100, notaMinima: 70, aprovada: true, acertos: 1, totalDefeitos: 1, naoEncontrados: 0,
      falsosPositivos: 0, tipoTrocado: 0, decisao: null, confianca: null, licao: null, tentativas: 1,
      itens: [{ situacao: 'Acerto', ponto: 'p1', rotulo: 'Ponte', texto: 'Isso.', marcado: 'ponte', x: 556, y: 142, raio: 18, caixa: null }],
    });
    await f.whenStable();
    f.detectChanges();
    expect(aprovada).toBe(true);
    expect(raiz.querySelector('.ins-nota')?.textContent).toContain('100%');
  });

  it('fora da área de inspeção não marca', () => {
    const f = montar();
    const raiz: HTMLElement = f.nativeElement;
    (raiz.querySelector('[data-acao="modo-guiado"]') as HTMLButtonElement).click();
    f.detectChanges();
    tocar(raiz.querySelector('.ins-board') as HTMLElement, 5, 5);
    f.detectChanges();
    expect(raiz.querySelectorAll('.ins-pin').length).toBe(0);
    expect(raiz.textContent).toContain('Marque sobre a placa.');
  });

  it('modo guiado confere cada marcação no servidor', async () => {
    const f = montar();
    const raiz: HTMLElement = f.nativeElement;
    (raiz.querySelector('[data-acao="modo-guiado"]') as HTMLButtonElement).click();
    f.detectChanges();
    tocar(raiz.querySelector('.ins-board') as HTMLElement, 300, 300);
    f.detectChanges();
    (Array.from(raiz.querySelectorAll('.ins-cl')).find((b) => b.textContent?.includes('Ponte')) as HTMLButtonElement).click();
    const req = http.expectOne('/api/v1/avaliacao/cursos/c1/simulacoes/3/verificar');
    expect(req.request.body).toEqual({ x: 300, y: 300, l: 0, a: 0, classe: 'ponte' });
    req.flush({ ponto: null, correta: false, mensagem: 'Nada aqui.' });
    await f.whenStable();
    f.detectChanges();
    expect(raiz.querySelector('.ins-pin')?.getAttribute('data-estado')).toBe('erro');
    expect(raiz.textContent).toContain('Nada aqui.');
  });
});
