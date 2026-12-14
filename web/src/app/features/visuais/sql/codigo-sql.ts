import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const PALAVRAS = new Set(
  ('SELECT FROM WHERE GROUP BY ORDER HAVING JOIN INNER LEFT RIGHT FULL CROSS OUTER ON UNION ALL EXCEPT INTERSECT AS AND OR NOT ' +
    'TOP DISTINCT OFFSET FETCH NEXT ROWS ONLY WHEN THEN ELSE END CASE IN IS NULL LIKE BETWEEN EXISTS SET VALUES INTO OVER PARTITION ' +
    'ASC DESC WITH INSERT UPDATE DELETE BEGIN TRAN TRANSACTION COMMIT ROLLBACK CREATE ALTER VIEW FUNCTION PROCEDURE PROC RETURNS RETURN TABLE ' +
    'INDEX PRIMARY KEY FOREIGN REFERENCES CHECK UNIQUE DEFAULT IDENTITY DECLARE EXEC TRY CATCH IF PRINT GO PERCENT TIES').split(' '),
);

interface Pedaco {
  readonly t: string;
  readonly c: string;
  readonly aceso: boolean;
  readonly comando: boolean;
}

/**
 * Código SQL com cores (palavra-chave, texto, número, comentário) e um trecho aceso: o da etapa que a cena está
 * mostrando. É o elo entre o que a pessoa lê no código e o que acontece na tabela.
 */
@Component({
  selector: 'td-vz-codigo-sql',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'vzc' },
  template: `<pre class="vzc-pre" [attr.aria-label]="'Código SQL: ' + sql()"><code>@for (p of pedacos(); track $index) {<span [class]="p.c" [class.aceso]="p.aceso" [class.cmd]="p.comando">{{ p.t }}</span>}</code></pre>`,
  styles: `
    :host { display: block; }
    .vzc-pre {
      margin: 0; padding: 14px 16px; border-radius: 12px; background: #0f172a; color: #e2e8f0; overflow-x: auto;
      font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 13.5px; line-height: 1.65;
    }
    .kw { color: #7dd3fc; font-weight: 600; }
    .str { color: #fca5a5; }
    .num { color: #fcd34d; }
    .com { color: #94a3b8; font-style: italic; }
    .fn { color: #c4b5fd; }
    span { transition: background-color 300ms, color 300ms, opacity 300ms; }
    .cmd:not(.aceso) { opacity: .95; }
    .aceso { background: rgba(250, 204, 21, .24); }
    :host(.apagar) span:not(.aceso):not(.cmd) { opacity: .45; }
  `,
})
export class CodigoSql {
  readonly sql = input.required<string>();
  /** Comando (dentro do script) da etapa atual. */
  readonly comando = input<string | undefined>(undefined);
  /** Trecho a acender (dentro do comando). */
  readonly trecho = input<string | undefined>(undefined);

  private readonly faixa = computed((): { cmd: [number, number] | null; ace: [number, number] | null } => {
    const sql = this.sql();
    const comando = this.comando()?.trim();
    let base = 0;
    let cmd: [number, number] | null = null;
    if (comando) {
      const i = sql.indexOf(comando);
      if (i >= 0) {
        base = i;
        cmd = [i, i + comando.length];
      }
    }
    const t = this.trecho()?.trim();
    if (!t) return { cmd, ace: null };
    const alvo = cmd ? sql.slice(cmd[0], cmd[1]) : sql;
    let j = alvo.indexOf(t);
    if (j < 0) j = alvo.toLowerCase().indexOf(t.toLowerCase());
    return { cmd, ace: j >= 0 ? [base + j, base + j + t.length] : null };
  });

  protected readonly pedacos = computed((): Pedaco[] => {
    const sql = this.sql();
    const { cmd, ace } = this.faixa();
    const re = /(--[^\n]*)|(N?'(?:[^']|'')*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_@#][\w@#$]*)(?=\s*\()|([A-Za-z_@#][\w@#$]*)|(\s+)|([\s\S])/g;
    const out: Pedaco[] = [];
    let m: RegExpExecArray | null;
    // Cortes nos limites do trecho aceso e do comando, para pintar só o que importa.
    const cortes = [cmd?.[0], cmd?.[1], ace?.[0], ace?.[1]].filter((x): x is number => x !== undefined);
    while ((m = re.exec(sql))) {
      const cls = m[1] ? 'com' : m[2] ? 'str' : m[3] ? 'num' : m[4] ? (PALAVRAS.has(m[4].toUpperCase()) ? 'kw' : 'fn') : m[5] && PALAVRAS.has(m[5].toUpperCase()) ? 'kw' : '';
      let ini = m.index;
      const fim = m.index + m[0].length;
      const dentro = cortes.filter((c) => c > ini && c < fim).sort((a, b) => a - b);
      for (const c of [...dentro, fim]) {
        const t = sql.slice(ini, c);
        out.push({ t, c: cls, aceso: !!ace && ini >= ace[0] && c <= ace[1], comando: !!cmd && ini >= cmd[0] && c <= cmd[1] });
        ini = c;
      }
    }
    return out;
  });
}
