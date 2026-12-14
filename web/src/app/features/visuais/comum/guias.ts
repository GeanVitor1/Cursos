import type { PassoGuia } from './guia';

/**
 * Tutorial guiado de cada cena (regra: toda cena abre com tutorial na primeira vez; ver conteudo/CLAUDE.md).
 * Um roteiro por componente e modo, com os alvos por seletor CSS dentro da cena. Passo cujo alvo não aparece na
 * tela (ex.: abas escondidas porque a tela fixou um modo) é pulado sozinho. A tela pode trocar os passos com
 * `tutorial:` ou desligar com `tutorial: false`; o componente pode expor `passosGuia` (ex.: caixa-email).
 *
 * Ao criar um componente de cena, acrescente aqui o roteiro dele: o que tocar primeiro, um exemplo feito na hora
 * (passo com `clicar`) e onde ler o resultado. Texto em linguagem do dia a dia, sem termo técnico antes da hora.
 */
export interface Roteiro {
  readonly chave: string;
  readonly passos: readonly PassoGuia[];
}

type Dados = Readonly<Record<string, unknown>>;

/** Controles de animação em passos (td-vz-passos): o play, o avanço no próprio ritmo e a narração. */
const ANIMACAO: readonly PassoGuia[] = [
  { alvo: '.vz-bt-play', clicar: true, texto: 'Toque no play: a cena acontece sozinha, um passo de cada vez.' },
  { alvo: '.vz-passos-barra [aria-label="Próximo passo"]', texto: 'Prefere ir no seu ritmo? Pause e use este botão para avançar um passo. Os pontinhos ao lado levam direto a qualquer passo, e o primeiro botão recomeça.' },
  { alvo: '.vz-narracao', texto: 'Aqui embaixo aparece, em palavras, o que acontece em cada passo. Leia junto com a cena.' },
];

/** Abas que trocam a situação mostrada (só aparecem quando comparar é o objetivo da tela). */
function abas(texto = 'Estes botões trocam a situação mostrada. Depois de ver uma, troque e compare com a outra.'): PassoGuia {
  return { alvo: '.vz-seg', texto };
}

function modo(d: Dados, padrao: string, campo = 'modo'): string {
  const m = d[campo];
  return typeof m === 'string' && m ? m : padrao;
}

const ROTEIROS: Readonly<Record<string, (d: Dados) => Roteiro>> = {
  fluxo: () => ({ chave: 'fluxo', passos: [...ANIMACAO, abas()] }),

  execucao: () => ({
    chave: 'execucao',
    passos: [
      ANIMACAO[0],
      { alvo: '.ex-codigo-caixa', texto: 'A linha acesa, com a seta, é a que está rodando agora. Quando a execução pula para outro lugar, um selo mostra de onde ela veio.' },
      ANIMACAO[1],
      ANIMACAO[2],
    ],
  }),

  'sql-servidor': () => ({
    chave: 'sql-servidor',
    passos: [
      { alvo: ['.vzs-db.principal', '.vzs-db', '.vzg-linha.clicavel'], clicar: true, texto: 'Toque no banco aceso para entrar nele.' },
      { alvo: ['.vzs-sis', '.vzg-linha.clicavel'], clicar: true, texto: 'Agora toque num item para descer mais um nível e ver o que tem dentro.' },
      { texto: 'Para voltar, use o caminho no topo da cena (ou a tecla Esc). Explore à vontade: nada aqui muda os dados.' },
    ],
  }),

  'sql-tabela': (d) => {
    const m = modo(d, 'anatomia');
    if (m === 'regras') {
      return {
        chave: 'sql-tabela:regras',
        passos: [
          { alvo: '.vzt-parte', clicar: true, texto: 'Escolha uma das linhas prontas para tentar guardar na tabela.' },
          { alvo: '.btn-primary', clicar: true, texto: 'Agora tente guardar. Veja se o banco aceita ou recusa, e o porquê.' },
          { alvo: 'input', texto: 'Você também pode digitar os valores você mesmo e tentar de novo. Teste o que quiser.' },
        ],
      };
    }
    if (m === 'chaves') {
      return {
        chave: 'sql-tabela:chaves',
        passos: [
          { alvo: ['.vzt-td.fk', '.vzt-td'], clicar: true, texto: 'Toque neste valor: a cena acende as linhas que repetem o mesmo valor e mostra, ao lado, para onde ele aponta.' },
          { alvo: '.vzt-parte', texto: 'Estes botões mostram cada parte da tabela. Toque em outros valores e compare.' },
        ],
      };
    }
    return {
      chave: 'sql-tabela:anatomia',
      passos: [
        { alvo: ['.vzt-td.num', '.vzt-td'], clicar: true, texto: 'Toque numa célula: a linha e a coluna dela acendem, e a cena diz o que aquele valor significa.' },
        { alvo: '.vzt-th-nome', clicar: true, texto: 'Agora toque no nome de uma coluna para acender a coluna inteira.' },
        { alvo: '.vzt-parte', texto: 'Estes botões acendem cada parte da tabela. Toque em todos para conhecer os nomes.' },
      ],
    };
  },

  'sql-consulta': () => ({
    chave: 'sql-consulta',
    passos: [
      ANIMACAO[0],
      { alvo: '.sqlc-etapa', texto: 'Cada etapa do comando aparece aqui. Toque em uma para ver o que ela fez com as linhas, e o trecho do código fica aceso.' },
      ANIMACAO[1],
      { alvo: '.btn-ghost', texto: 'Quer testar outra versão? Este botão deixa você mudar o comando e rodar de novo.' },
      abas('Estes botões trocam o exemplo. Compare o resultado de um com o do outro.'),
    ],
  }),

  'sql-relacoes': () => ({
    chave: 'sql-relacoes',
    passos: [
      { alvo: '.vzr-linha', clicar: true, texto: 'Toque numa linha: a cena segue a ligação e acende as linhas das outras tabelas que têm a ver com ela.' },
      { alvo: '.vzr-col.fk', texto: 'As colunas com seta guardam o número de uma linha de outra tabela. O fio mostra para onde cada uma aponta.' },
      abas('Estes botões tentam quebrar a ligação. Toque e veja o banco impedir.'),
    ],
  }),

  'sql-indice': () => ({
    chave: 'sql-indice',
    passos: [
      ANIMACAO[0],
      { alvo: '.vzi-barra', texto: 'As barras comparam quantas páginas cada busca precisou ler. Toque numa para ver aquela busca.' },
      ANIMACAO[1],
      ANIMACAO[2],
    ],
  }),

  'sql-transacao': () => ({
    chave: 'sql-transacao',
    passos: [
      ANIMACAO[0],
      { alvo: '.tx-tempo-cel', texto: 'Esta faixa mostra a ordem dos comandos das duas pessoas. Toque em um para ir direto a ele.' },
      ANIMACAO[1],
      ANIMACAO[2],
    ],
  }),

  'sql-plano': () => ({
    chave: 'sql-plano',
    passos: [
      { alvo: ['.vzp-no.atencao', '.vzp-no'], clicar: true, texto: 'Cada caixa é uma etapa do trabalho do banco. Toque nesta para ler o que ela faz e se ela pesa.' },
      { texto: 'As setas levam as linhas da direita para a esquerda; quanto mais grossa, mais linhas passam. Toque nas outras caixas.' },
      abas('Estes botões trocam o plano. Compare o antes com o depois.'),
    ],
  }),

  'sql-injecao': () => ({
    chave: 'sql-injecao',
    passos: [
      { alvo: '.inj-sug-bt', clicar: true, texto: 'Toque numa sugestão para colocar o texto no campo de busca.' },
      { alvo: '.btn-primary', clicar: true, texto: 'Agora busque e veja o que o sistema montou e o que voltou.' },
      { alvo: '.inj-campo', texto: 'Você também pode digitar no campo o que quiser e buscar de novo.' },
      abas('Estes botões trocam a forma como o sistema monta a busca. Compare as duas com o mesmo texto.'),
    ],
  }),

  'planilha-conflito': () => ({
    chave: 'planilha-conflito',
    passos: [
      { alvo: ['.pc-acao.btn-primary', '.pc-acao'], clicar: true, texto: 'Você decide a ordem: toque aqui para essa pessoa registrar a venda dela.' },
      { alvo: ['.pc-acao.btn-primary', '.pc-acao'], clicar: true, texto: 'Agora a outra pessoa. Depois confira o estoque e veja o que aconteceu.' },
      { alvo: '.btn-ghost', texto: 'Este botão recomeça. Teste a ordem contrária.' },
      abas('Estes botões trocam entre a planilha e o banco. Faça o mesmo nos dois e compare.'),
    ],
  }),

  'conversa-celular': () => ({
    chave: 'conversa-celular',
    passos: [
      { alvo: ['.cc-balao', '.cc-fala'], clicar: true, texto: 'Toque numa mensagem: a cena mostra se ela tem um sinal de golpe e qual é.' },
      { alvo: ['.cc-topo-quem', '.cc-lig-quem'], texto: 'Tocar em quem está falando mostra o número ou o contato de verdade.' },
      { alvo: '.cc-opcao', clicar: true, texto: 'Quando a conversa parar, você decide o que fazer. Escolha e veja a consequência.' },
      { alvo: '.cc-fim-bts .btn', texto: 'Dá para voltar e testar outro caminho. Experimente todos.' },
    ],
  }),

  'forca-senha': () => ({
    chave: 'forca-senha',
    passos: [
      { alvo: '.fs-ex', clicar: true, texto: 'Toque num exemplo para colocar no campo e ver quanto tempo um programa leva para adivinhar.' },
      { alvo: '.fs-campo', texto: 'Você também pode digitar uma senha de teste. Nada sai do seu navegador, mas não use a sua senha de verdade.' },
      { alvo: '.fs-sortear', texto: 'Este botão sorteia uma frase-senha. Compare o tempo dela com o das outras.' },
    ],
  }),

  autenticador: (d) => {
    const c = modo(d, 'codigo', 'cena');
    const passos: Record<string, readonly PassoGuia[]> = {
      codigo: [
        { alvo: '.au-conta-app', clicar: true, texto: 'Este é o app no celular. Toque no código para usá-lo no login.' },
        { alvo: '.btn-primary', clicar: true, texto: 'Agora confirme a entrada e veja o resultado. Depois espere o código trocar e tente com o antigo.' },
      ],
      vazada: [
        { alvo: '.btn-primary', clicar: true, texto: 'Aqui você faz o papel do golpista, que já tem a senha. Tente entrar.' },
        abas('Agora troque aqui e tente de novo, com o segundo fator ligado.'),
      ],
      fadiga: [
        { alvo: ['.au-negar', '.au-aprovar'], clicar: true, texto: 'Chegou um pedido de entrada que você não fez. Decida: aprovar ou negar? Veja o que acontece.' },
      ],
      telefone: [
        { alvo: '.au-lig-num', clicar: true, texto: 'Alguém dizendo ser do suporte está ligando. Toque no número para ver de onde vem a ligação.' },
        { alvo: '.au-opcao', clicar: true, texto: 'Quando ele pedir algo, escolha o que responder e veja a consequência.' },
      ],
    };
    return { chave: 'autenticador:' + c, passos: passos[c] ?? passos['codigo'] };
  },

  'cofre-senhas': (d) => {
    const c = modo(d, 'cofre', 'cena');
    const passos: Record<string, readonly PassoGuia[]> = {
      cofre: [
        { alvo: '.btn-primary', clicar: true, texto: 'O cofre está trancado. Toque para abrir com a senha-mestra e ver o que tem dentro.' },
        abas('Troque aqui para comparar as senhas de antes com as do gerenciador.'),
      ],
      preencher: [
        { alvo: '.cf-aba', clicar: true, texto: 'Toque numa aba para visitar outro site.' },
        { alvo: '.cf-gerenciador', clicar: true, texto: 'Toque no gerenciador: ele só oferece a senha no site certo. Repare onde ele se recusa.' },
      ],
      gerar: [
        { alvo: '.vz-seg', texto: 'Escolha se a senha é feita de letras e símbolos ou de palavras.' },
        { alvo: '.btn-sm', clicar: true, texto: 'Toque para gerar uma senha nova e veja a força dela.' },
      ],
      mestra: [
        { alvo: '.cf-op', clicar: true, texto: 'Escolha uma senha-mestra e veja quanto ela aguenta.' },
        abas('Troque aqui para ver o outro ataque.'),
      ],
    };
    return { chave: 'cofre-senhas:' + c, passos: passos[c] ?? passos['cofre'] };
  },

  'leitor-dominio': (d) => ({
    chave: 'leitor-dominio:' + modo(d, 'ler'),
    passos: [
      { alvo: '.ld-ped', clicar: true, texto: 'O endereço está quebrado em pedaços. Toque no pedaço que você acha que diz quem é o dono.' },
      ANIMACAO[0],
      { alvo: '.ld-tab', texto: 'Estas abas trocam o endereço. Faça o mesmo com cada um.' },
      { alvo: 'input', texto: 'Aqui você pode testar qualquer endereço. Nada sai do seu navegador.' },
    ],
  }),

  solda: () => ({
    chave: 'solda',
    passos: [
      { alvo: ['.sd-lampada', '.sd-nome'], texto: 'Arraste a luz ou toque numa junta: o defeito aparece no reflexo, no brilho e no formato.' },
      { alvo: '.vz-chip', clicar: true, texto: 'Toque aqui para ver o detalhe desta parte.' },
      { alvo: 'input[type="range"]', texto: 'Mova este controle e veja a junta mudar.' },
      abas('Estes botões trocam a lupa ou a liga. Compare.'),
    ],
  }),

  bancada: (d) => {
    const m = modo(d, 'explorar');
    if (m === 'procedimento') return { chave: 'bancada:procedimento', passos: ANIMACAO };
    if (m === 'luz') {
      return {
        chave: 'bancada:luz',
        passos: [
          { alvo: '.vz-seg', clicar: true, texto: 'Troque a luz e a posição da placa. Veja, pela lupa, a junta com defeito aparecer ou sumir.' },
        ],
      };
    }
    return {
      chave: 'bancada:explorar',
      passos: [{ alvo: '.bc-pino', clicar: true, texto: 'Toque num número para ver o equipamento e para que ele serve. Depois toque nos outros.' }],
    };
  },

  'monitor-padroes': () => ({
    chave: 'monitor-padroes',
    passos: [
      { alvo: '.mp-pad', clicar: true, texto: 'Toque num padrão de teste: a tela muda de cor e alguns defeitos aparecem ou somem.' },
      abas('Use a lupa para aumentar a tela e ver de perto.'),
      { alvo: 'input[type="range"]', texto: 'Mova a cabeça com este controle: reflexo e sujeira mudam de lugar, defeito do painel não.' },
    ],
  }),

  'placa-mapa': (d) => {
    const m = modo(d, 'regioes');
    const passos: Record<string, readonly PassoGuia[]> = {
      regioes: [{ alvo: '.vz-chip', clicar: true, texto: 'Toque numa região para ver onde ela fica na placa e o que procurar ali.' }],
      varredura: ANIMACAO,
      lupa: [
        { alvo: '.pm-placa', texto: 'Arraste a lupa pela placa para ver de perto.' },
        abas('Troque o aumento e veja o campo de visão encolher.'),
      ],
      marcas: [
        { alvo: '.pm-pino', clicar: true, texto: 'Toque numa marca para ver de perto o que tem ali.' },
        { alvo: '.pm-classifica .btn', texto: 'Decida: é defeito ou não é? Toque na sua resposta.' },
      ],
      lote: [abas('Escolha uma placa ou junte todas para o defeito repetido aparecer.')],
    };
    return { chave: 'placa-mapa:' + m, passos: passos[m] ?? passos['regioes'] };
  },

  'caminho-peca': () => ({ chave: 'caminho-peca', passos: ANIMACAO }),

  'registro-nc': (d) => {
    const m = modo(d, 'ficha');
    if (m === 'lote') {
      return {
        chave: 'registro-nc:lote',
        passos: [
          { alvo: '.btn-sm', clicar: true, texto: 'Toque para mostrar o lote de cada peça.' },
          { texto: 'Agora agrupe por lote e deixe só as reprovadas: veja se aparece um padrão.' },
        ],
      };
    }
    return {
      chave: 'registro-nc:ficha',
      passos: [{ alvo: '.rn-campo', clicar: true, texto: 'Toque num campo do registro para ver quem usa aquela informação e para quê.' }],
    };
  },

  // Redes: cada cena expõe passosGuia com os dados dela; estes são o roteiro de reserva.
  'rede-aparelhos': (d) => ({
    chave: 'rede-aparelhos:' + modo(d, 'explorar'),
    passos: [{ alvo: ['.ra-no-bt', '[data-acao]', '.btn-primary'], clicar: true, texto: 'Toque num aparelho da rede (ou no botão em destaque) e leia, embaixo, o que acontece e por quê.' }],
  }),

  'rede-portas': (d) => ({ chave: 'rede-portas:' + modo(d, 'padrao'), passos: [{ alvo: ['.rp-porta', '.vz-bt-play', '.rp-op'], clicar: true, texto: 'Toque numa porta de um servidor (ou no botão em destaque) e leia, embaixo, para qual programa o envio vai e por quê.' }] }),
  'rede-conversa': (d) => {
    const aps = Array.isArray(d['aparelhos']) ? (d['aparelhos'] as Record<string, unknown>[]) : [];
    const passos = Array.isArray(d['passos']) ? (d['passos'] as Record<string, unknown>[]) : [];
    const msg = passos.flatMap((p) => (Array.isArray(p['mensagens']) ? (p['mensagens'] as Record<string, unknown>[]) : []))[0];
    const nome = (id: unknown) => String(aps.find((a) => a['id'] === id)?.['nome'] ?? id ?? '');
    const viagem = msg
      ? `Repare no primeiro passo: ${msg['rotulo'] ? '"' + String(msg['rotulo']) + '"' : 'a mensagem'} sai de ${nome(msg['de'])} e anda pela linha até ${nome(msg['para'])}. O cartão que viaja mostra o que está passando pela rede.`
      : 'Repare no que viaja de um aparelho para o outro: o cartão mostra o que está passando pela rede.';
    return {
      chave: 'rede-conversa:' + String(d['titulo'] ?? ''),
      passos: [
        { alvo: '.rv-grade', texto: `Cada cartão é um aparelho de verdade: a cor e o nome dizem de quem é, a tela mostra o que está aberto e o servidor mostra a pasta com os arquivos que guarda.` },
        { alvo: '.vz-bt-play', clicar: true, texto: 'Toque no play: a história acontece um passo de cada vez, no ritmo de leitura.' },
        { alvo: '.rv-area', texto: viagem },
        ANIMACAO[1],
        ANIMACAO[2],
        abas('Estes botões trocam a situação. Veja uma até o fim, troque e compare o caminho que os dados fazem em cada uma.'),
      ],
    };
  },
  'rede-pacotes': (d) => ({ chave: 'rede-pacotes:' + modo(d, 'padrao'), passos: [ANIMACAO[0], ANIMACAO[1], ANIMACAO[2]] }),
  'rede-medidas': (d) => ({ chave: 'rede-medidas:' + modo(d, 'padrao'), passos: [{ alvo: 'input[type="range"]', texto: 'Arraste os controles da conexão e acompanhe, embaixo, o tempo da tarefa mudar. A barra mostra se o que pesa é a viagem ou a quantidade de dados.' }] }),
  'rede-tipos': (d) => ({ chave: 'rede-tipos:' + modo(d, 'padrao'), passos: [{ alvo: ['.rt-rot', '.rt-esp'], clicar: true, texto: 'Toque num rótulo para ver que área aquele tipo de rede cobre, com um exemplo do dia a dia.' }] }),

  'rede-camadas': (d) => ({ chave: 'rede-camadas:' + modo(d, 'encapsular'), passos: [{ alvo: ['.vz-bt-play', '.rc-osi-c', '.rc-cam-bt'], clicar: true, texto: 'Toque no botão em destaque (ou numa camada) e acompanhe o que cada camada da rede faz com o pedido.' }] }),
  'rede-ip': (d) => ({ chave: 'rede-ip:' + modo(d, 'bits'), passos: [{ alvo: ['.ri-bit', 'input[type="range"]', '.ri-op', '.ri-v6-acoes .btn'], clicar: true, texto: 'Mexa no endereço (bits, prefixo ou botões) e leia, logo abaixo, o que mudou e por quê.' }] }),
  'rede-subredes': (d) => ({ chave: 'rede-subredes:' + modo(d, 'iguais'), passos: [{ alvo: ['[data-partes]', '.rs-tam'], clicar: true, texto: 'Escolha como dividir o bloco de endereços e veja, na barra, o pedaço que cada rede ganhou.' }] }),
  'rede-nat': (d) => ({ chave: 'rede-nat:' + modo(d, 'traduzir'), passos: [{ alvo: ['.vz-bt-play', '.rn-no-bt'], clicar: true, texto: 'Acompanhe a etiqueta do pacote e a tabela do roteador: é ela que diz para quem vai cada resposta.' }] }),
  'rede-transporte': (d) => ({ chave: 'rede-transporte:' + modo(d, 'handshake'), passos: [{ alvo: ['.vz-bt-play', '.rx-op'], clicar: true, texto: 'Acompanhe as mensagens entre o navegador e o servidor: veja o que o TCP confere antes de seguir.' }] }),
  'rede-terminal': () => ({ chave: 'rede-terminal', passos: [{ alvo: '.rt-campo', texto: 'Leia a missão, digite o comando no terminal e tecle Enter. A resposta do computador aparece logo abaixo, com o que ela quer dizer.' }] }),
  'rede-dns': () => ({ chave: 'rede-dns', passos: [{ alvo: '.rd-zona', texto: 'Leia a missão, escolha o tipo e o destino do registro e salve. Embaixo aparece o que quem perguntar pelo nome passa a receber.' }] }),
  'rede-http': (d) => ({ chave: 'rede-http:' + modo(d, 'explorar'), passos: [{ alvo: ['.rh-parte', '.rh-cod'], texto: 'Toque nas partes destacadas da mensagem (ou nos códigos) e leia a explicação de cada uma.' }] }),
  'rede-api': () => ({ chave: 'rede-api', passos: [{ alvo: '.ra-cliente', texto: 'Escolha o método, escreva o caminho e toque em Enviar. A resposta da API aparece embaixo, com o código e o JSON.' }] }),
  'rede-certificado': (d) => ({ chave: 'rede-certificado:' + modo(d, 'inspecionar'), passos: [{ alvo: '.rc-cert', texto: 'Confira o nome, a validade e a cadeia de confiança do certificado.' }] }),
  'rede-iis': () => ({ chave: 'rede-iis', passos: [{ alvo: '.ri-janela', texto: 'Leia a missão e ajuste as associações e o pool do IIS até cada site abrir.' }] }),

  'rede-switch': (d) => ({ chave: 'rede-switch:' + modo(d, 'aprender'), passos: [{ alvo: '.sw-rede', texto: 'Toque em quem manda e depois em quem recebe, e acompanhe a tabela do switch.' }] }),
  'rede-rotas': (d) => ({ chave: 'rede-rotas:' + modo(d, 'tabela'), passos: [{ alvo: ['.rt-tab', '.rt-mapa'], texto: 'Escolha a rota que o roteador usa para cada pacote, ou monte o caminho mais barato.' }] }),
  'rede-wifi': (d) => ({ chave: 'rede-wifi:' + modo(d, 'bandas'), passos: [{ alvo: ['.wf-planta', '.wf-espectro'], texto: 'Troque a faixa e veja o sinal em cada sala, ou ajuste os canais até as curvas não se cruzarem.' }] }),
  'rede-firewall': (d) => ({ chave: 'rede-firewall:' + modo(d, 'regras'), passos: [{ alvo: ['.fw-regras', '.fw-mapa', '.fw-log'], texto: 'Arrume as regras, separe os servidores ou ache as linhas pedidas no registro do firewall.' }] }),
  'rede-captura': (d) => ({ chave: 'rede-captura:' + modo(d, 'explorar'), passos: [{ alvo: '.cp-lista', texto: 'Toque nos pacotes para ver as camadas, ou escreva um filtro para mostrar só o que a missão pede.' }] }),
  'rede-qos': () => ({ chave: 'rede-qos', passos: [{ alvo: '.qs-chaves', texto: 'Ligue e desligue as chaves e veja o atraso, a variação e a perda da voz e o tempo do backup.' }] }),
  'rede-monitor': (d) => ({ chave: 'rede-monitor:' + modo(d, 'painel'), passos: [{ alvo: ['.mo-barras', '.mo-conv'], texto: 'Leia o painel do monitor e cumpra cada missão: ache a hora em que a ligação lota ou a conversa que a missão pede.' }] }),
  'rede-diagnostico': () => ({ chave: 'rede-diagnostico', passos: [{ alvo: '.dg-testes', texto: 'Rode os testes de baixo para cima, pare no primeiro que falha e aponte a causa.' }] }),
  'rede-nuvem': (d) => ({ chave: 'rede-nuvem:' + modo(d, 'subredes'), passos: [{ alvo: ['.nv-subs', '.nv-grupos'], texto: 'Ponha cada recurso na sub-rede certa, ou escolha quem pode chegar a cada um, e toque em Conferir.' }] }),
  'rede-automacao': () => ({ chave: 'rede-automacao', passos: [{ alvo: '.au-script', texto: 'Complete o modelo com o endereço novo, teste num switch e aplique nos 30.' }] }),
  'idioma-vocab': (d) =>
    modo(d, 'explorar') === 'ouvir'
      ? {
          chave: 'idioma-vocab:ouvir',
          passos: [
            { alvo: '.iv-ouvir', clicar: true, texto: 'Toque aqui: a voz diz uma das palavras dos cartões em inglês. Ouça com atenção ao começo da palavra, que é onde elas mais mudam.' },
            { alvo: '.iv-carta', texto: 'Agora toque no cartão da palavra que você ouviu. Se errar, a cena fala a palavra daquele cartão para você comparar com a que ouviu.' },
            { alvo: '.iv-contador', texto: 'Aqui você acompanha quantas palavras já reconheceu. Ouça de novo quantas vezes quiser: treinar o ouvido é o objetivo.' },
          ],
        }
      : {
          chave: 'idioma-vocab:explorar',
          passos: [
            { alvo: '.iv-carta', clicar: true, texto: 'Toque neste cartão. Você ouve a palavra em inglês e vê, embaixo, o que ela quer dizer e quando se usa.' },
            { alvo: '.iv-som', texto: 'Esta linha mostra como se fala, escrito com letras do português. A sílaba em maiúsculas é a mais forte. Repita em voz alta junto com a voz.' },
            { alvo: '.iv-contador', texto: 'Ouça todos os cartões para seguir. Pode tocar de novo em qualquer um para ouvir outra vez.' },
          ],
        },
  'idioma-dialogo': () => ({
    chave: 'idioma-dialogo',
    passos: [
      { alvo: '.id-elenco', texto: 'Antes de começar, veja onde a conversa acontece e quem fala. A pessoa marcada como você é quem você vai responder.' },
      { alvo: '.id-prox', clicar: true, texto: 'Toque para a primeira fala entrar. Cada fala é dita em inglês pela voz do aparelho.' },
      { alvo: '.id-balao', clicar: true, texto: 'Não entendeu alguma palavra? Toque no balão para ver a tradução. Tente entender primeiro sem ela.' },
      { alvo: ['.id-opcao', '.id-prox'], texto: 'Quando for a sua vez, escolha a resposta que combina com a fala anterior. Se errar, a cena explica por quê e você tenta de novo.' },
    ],
  }),
  'idioma-montar': () => ({
    chave: 'idioma-montar',
    passos: [
      { alvo: '.im-quer', texto: 'Aqui está a situação e o que se quer dizer em português. A sua tarefa é dizer a mesma coisa em inglês.' },
      { alvo: '.im-banco .im-peca', clicar: true, texto: 'Toque nas palavras na ordem da frase. Cada uma sobe para a linha de cima. Tocou na errada? Toque nela lá em cima para devolver.' },
      { alvo: '.im-acoes .btn-primary', texto: 'Com a linha completa, toque em Conferir. Se a ordem não bater, a cena mostra a primeira palavra fora do lugar.' },
    ],
  }),
  refusao: () => ({
    chave: 'refusao',
    passos: [abas('Escolha o que deu errado no processo.'), ...ANIMACAO],
  }),
};

/** Roteiro do tutorial para uma cena, ou null se o componente não tem um (aí vale o passo padrão). */
export function roteiroDaCena(componente: string, dados: Dados): Roteiro | null {
  const r = ROTEIROS[componente];
  return r ? r(dados) : null;
}

/** Componentes com roteiro (o teste confere que toda cena registrada tem o seu). */
export const COMPONENTES_COM_ROTEIRO: readonly string[] = Object.keys(ROTEIROS);
