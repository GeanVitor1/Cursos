import type { VisualTela } from '../../core/conteudo';
import { EXEMPLOS_GERAL } from './geral/exemplos';
import { EXEMPLOS_IDIOMAS } from './idiomas/exemplos';
import { EXEMPLOS_INDUSTRIA } from './industria/exemplos';
import { EXEMPLOS_REDES } from './redes/exemplos';
import { EXEMPLOS_SEGURANCA } from './seguranca/exemplos';
import { EXEMPLOS_SQL } from './sql/exemplos';

/** Um exemplo da galeria: o mesmo formato do visual: de uma tela (YAML → JSON). */
export interface Exemplo {
  readonly titulo: string;
  readonly visual: VisualTela;
}

/**
 * Dados de exemplo de cada cena, para a galeria de desenvolvimento (/dev/visuais). Todo componente novo ganha ao
 * menos um exemplo no arquivo exemplos.ts da sua pasta.
 */
export const EXEMPLOS: readonly Exemplo[] = [...EXEMPLOS_GERAL, ...EXEMPLOS_SQL, ...EXEMPLOS_SEGURANCA, ...EXEMPLOS_INDUSTRIA, ...EXEMPLOS_REDES, ...EXEMPLOS_IDIOMAS];
