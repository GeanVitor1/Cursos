/** Missões do prompt simulado (rede-terminal): o que a pessoa digita, o que o computador responde e por quê. */
export interface MissaoTerminal {
  /** O que a pessoa precisa descobrir ou fazer, contado como situação. */
  readonly pedido: string;
  /** O comando esperado, como é mostrado em "Mostrar o comando". */
  readonly comando: string;
  /** Outras formas aceitas do mesmo comando. */
  readonly alternativas?: readonly string[];
  /** A resposta do computador, linha a linha. */
  readonly saida: string;
  /** O que a resposta quer dizer, em linguagem do dia a dia. */
  readonly explicacao: string;
  /** Dica quando a pessoa erra. */
  readonly dica: string;
  /** O prompt muda depois desta missão (ex.: ao entrar no servidor por SSH). */
  readonly promptDepois?: string;
}

export interface PresetTerminal { readonly prompt: string; readonly missoes: readonly MissaoTerminal[] }

/** Compara comandos como o Windows: sem diferença de maiúsculas e de espaços repetidos. */
export function normalizarComando(v: string): string {
  return v.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function confere(digitado: string, m: MissaoTerminal): boolean {
  const d = normalizarComando(digitado);
  return [m.comando, ...(m.alternativas ?? [])].some((c) => normalizarComando(c) === d);
}

const PING_OK = `Disparando 10.0.0.20 com 32 bytes de dados:
Resposta de 10.0.0.20: bytes=32 tempo=1ms TTL=128
Resposta de 10.0.0.20: bytes=32 tempo=1ms TTL=128
Resposta de 10.0.0.20: bytes=32 tempo<1ms TTL=128
Resposta de 10.0.0.20: bytes=32 tempo=1ms TTL=128

Estatísticas do Ping para 10.0.0.20:
    Pacotes: Enviados = 4, Recebidos = 4, Perdidos = 0 (0% de perda)`;

const PING_FALHA = `Disparando 10.0.0.99 com 32 bytes de dados:
Esgotado o tempo limite do pedido.
Esgotado o tempo limite do pedido.
Esgotado o tempo limite do pedido.
Esgotado o tempo limite do pedido.

Estatísticas do Ping para 10.0.0.99:
    Pacotes: Enviados = 4, Recebidos = 0, Perdidos = 4 (100% de perda)`;

const PING_NET = `Disparando 8.8.8.8 com 32 bytes de dados:
Resposta de 8.8.8.8: bytes=32 tempo=18ms TTL=117
Resposta de 8.8.8.8: bytes=32 tempo=17ms TTL=117
Resposta de 8.8.8.8: bytes=32 tempo=18ms TTL=117
Resposta de 8.8.8.8: bytes=32 tempo=19ms TTL=117

Estatísticas do Ping para 8.8.8.8:
    Pacotes: Enviados = 4, Recebidos = 4, Perdidos = 0 (0% de perda)`;

export const PRESETS_TERMINAL: Readonly<Record<string, PresetTerminal>> = {
  ping: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'A Ana não consegue abrir a pasta do setor no servidor de arquivos, no endereço 10.0.0.20. Primeiro, veja se o servidor está respondendo.',
        comando: 'ping 10.0.0.20',
        saida: PING_OK,
        explicacao: 'As 4 perguntas voltaram, em cerca de 1 ms: o servidor está ligado e a rede até ele funciona. O problema da pasta não é de rede: pode ser, por exemplo, a permissão de acesso da Ana.',
        dica: 'Escreva ping, um espaço e o endereço que você quer testar.',
      },
      {
        pedido: 'A impressora nova do setor, no 10.0.0.99, não imprime. Teste se ela responde.',
        comando: 'ping 10.0.0.99',
        saida: PING_FALHA,
        explicacao: 'Nenhuma resposta: 4 enviados, 0 recebidos. A impressora está desligada, fora da rede ou com outro endereço. Comece conferindo o cabo e o endereço dela.',
        dica: 'É o mesmo comando, só que com o endereço da impressora.',
      },
      {
        pedido: 'Agora veja se a saída para a internet funciona, testando o endereço 8.8.8.8, um servidor do Google que sempre responde.',
        comando: 'ping 8.8.8.8',
        saida: PING_NET,
        explicacao: 'Voltou tudo, em cerca de 18 ms: mais longe que o servidor da sala ao lado, mas funcionando. A internet está de pé.',
        dica: 'ping e o endereço 8.8.8.8.',
      },
    ],
  },
  tracert: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'Veja por quais roteadores os pacotes passam até chegar ao 8.8.8.8.',
        comando: 'tracert 8.8.8.8',
        saida: `Rastreando a rota para dns.google [8.8.8.8]
com no máximo 30 saltos:

  1    <1 ms    <1 ms    <1 ms  192.168.1.1
  2     6 ms     5 ms     6 ms  100.64.0.1
  3    12 ms    11 ms    12 ms  187.50.12.1
  4    18 ms    18 ms    17 ms  dns.google [8.8.8.8]

Rastreamento concluído.`,
        explicacao: 'Cada linha é um roteador no caminho. O 1 é o roteador da empresa, o 2 e o 3 são do provedor, e o 4 é o destino. Os três tempos de cada linha são três tentativas.',
        dica: 'Escreva tracert, um espaço e o endereço de destino.',
      },
      {
        pedido: 'O site da loja, no 200.150.10.30, não abre de jeito nenhum. Descubra até onde o caminho chega.',
        comando: 'tracert 200.150.10.30',
        saida: `Rastreando a rota para 200.150.10.30
com no máximo 30 saltos:

  1    <1 ms    <1 ms    <1 ms  192.168.1.1
  2     6 ms     6 ms     5 ms  100.64.0.1
  3     *        *        *     Esgotado o tempo limite do pedido.
  4     *        *        *     Esgotado o tempo limite do pedido.
  5     *        *        *     Esgotado o tempo limite do pedido.`,
        explicacao: 'O caminho chega até o salto 2, no provedor, e para. A rede da empresa está boa: o problema está do provedor em diante. É com ele que se abre o chamado.',
        dica: 'tracert e o endereço da loja, 200.150.10.30.',
      },
    ],
  },
  dns: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'Descubra qual endereço IP o nome portal.daten.com.br tem.',
        comando: 'nslookup portal.daten.com.br',
        saida: `Servidor:  dns.daten.local
Address:  10.0.0.2

Nome:    portal.daten.com.br
Address:  200.150.10.20`,
        explicacao: 'As duas primeiras linhas dizem quem respondeu: o servidor de DNS da empresa, no 10.0.0.2. As de baixo são a resposta: o portal fica no 200.150.10.20.',
        dica: 'Escreva nslookup, um espaço e o nome que você quer consultar.',
      },
      {
        pedido: 'Agora descubra qual servidor recebe os e-mails de quem escreve para @daten.com.br. Esse registro se chama MX.',
        comando: 'nslookup -type=mx daten.com.br',
        alternativas: ['nslookup -type=MX daten.com.br', 'nslookup -query=mx daten.com.br', 'nslookup -q=mx daten.com.br'],
        saida: `Servidor:  dns.daten.local
Address:  10.0.0.2

daten.com.br    MX preference = 10, mail exchanger = mail.daten.com.br`,
        explicacao: 'Os e-mails para @daten.com.br vão para mail.daten.com.br. O 10 é a prioridade: se houvesse mais de um servidor, o de número menor seria tentado primeiro.',
        dica: 'nslookup -type=mx e depois o domínio, sem o portal na frente: nslookup -type=mx daten.com.br.',
      },
      {
        pedido: 'A TI trocou o endereço do portal, mas o seu computador ainda guarda o endereço antigo. Apague as respostas que ele guardou.',
        comando: 'ipconfig /flushdns',
        saida: `Configuração de IP do Windows

Cache do DNS Resolver liberado com êxito.`,
        explicacao: 'O computador esqueceu as respostas guardadas. Na próxima vez que abrir o portal, ele pergunta de novo ao DNS e recebe o endereço novo.',
        dica: 'É o ipconfig com a opção /flushdns.',
      },
    ],
  },
  dhcp: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'O notebook do Bruno não acessa nada. Veja que endereço ele está usando.',
        comando: 'ipconfig',
        saida: `Configuração de IP do Windows

Adaptador Ethernet Ethernet:

   Sufixo DNS específico de conexão. . . . . :
   Endereço IPv4 de Configuração Automática. : 169.254.83.12
   Máscara de Sub-rede . . . . . . . . . . . : 255.255.0.0
   Gateway Padrão. . . . . . . . . . . . . . :`,
        explicacao: 'Endereço começando com 169.254 e gateway vazio: o notebook não encontrou o servidor que distribui endereços e inventou um sozinho. Com ele, não sai para lugar nenhum.',
        dica: 'Só a palavra ipconfig, sem nada depois.',
      },
      {
        pedido: 'O cabo estava solto e o Bruno já o encaixou. Faça o notebook devolver o endereço inventado.',
        comando: 'ipconfig /release',
        saida: `Configuração de IP do Windows

Adaptador Ethernet Ethernet:

   Sufixo DNS específico de conexão. . . . . :
   Gateway Padrão. . . . . . . . . . . . . . :`,
        explicacao: 'O notebook soltou o endereço: agora está sem nenhum. Falta pedir um novo.',
        dica: 'ipconfig com a opção /release, que quer dizer soltar.',
      },
      {
        pedido: 'Agora peça um endereço novo ao servidor que distribui os endereços.',
        comando: 'ipconfig /renew',
        saida: `Configuração de IP do Windows

Adaptador Ethernet Ethernet:

   Sufixo DNS específico de conexão. . . . . : daten.local
   Endereço IPv4. . . . . . . . . . . . . . : 192.168.1.37
   Máscara de Sub-rede . . . . . . . . . . . : 255.255.255.0
   Gateway Padrão. . . . . . . . . . . . . . : 192.168.1.1`,
        explicacao: 'Desta vez o pedido chegou ao servidor: o notebook recebeu o 192.168.1.37, a máscara e o gateway 192.168.1.1. Agora ele navega.',
        dica: 'ipconfig com a opção /renew, que quer dizer renovar.',
      },
      {
        pedido: 'Veja os detalhes: quem deu o endereço e até quando ele vale.',
        comando: 'ipconfig /all',
        saida: `Adaptador Ethernet Ethernet:

   Endereço Físico . . . . . . . . . . . . . : 3C-52-82-1A-7F-09
   DHCP Habilitado . . . . . . . . . . . . . : Sim
   Endereço IPv4. . . . . . . . . . . . . . : 192.168.1.37(Preferencial)
   Concessão Obtida. . . . . . . . . . . . . : terça-feira, 8 de dezembro de 2026 09:12:40
   Concessão Expira. . . . . . . . . . . . . : quarta-feira, 9 de dezembro de 2026 09:12:40
   Gateway Padrão. . . . . . . . . . . . . . : 192.168.1.1
   Servidor DHCP . . . . . . . . . . . . . . : 192.168.1.1
   Servidores DNS. . . . . . . . . . . . . . : 10.0.0.2`,
        explicacao: 'Quem deu o endereço foi o 192.168.1.1, o roteador. O endereço vale por um dia: antes de vencer, o notebook pede para renovar. Junto veio o DNS, 10.0.0.2.',
        dica: 'ipconfig com a opção /all, que mostra tudo.',
      },
    ],
  },
  ssh: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'Entre no servidor de arquivos, no 10.0.0.20, com o usuário suporte.',
        comando: 'ssh suporte@10.0.0.20',
        saida: `The authenticity of host '10.0.0.20 (10.0.0.20)' can't be established.
ED25519 key fingerprint is SHA256:q7Fz2kLx9pVbR4mWc1TnY8sHdE3aJ6uK0oGiP5rN2xA.
Are you sure you want to continue connecting (yes/no/[fingerprint])?`,
        explicacao: 'É a primeira vez que você fala com esse servidor, e ele mostrou a impressão digital da chave dele. A TI confirma que ela termina em 2xA: é ele mesmo.',
        dica: 'ssh, um espaço, o usuário, @ e o endereço, tudo junto: usuário@endereço.',
      },
      {
        pedido: 'A impressão digital confere com a que a TI passou. Aceite.',
        comando: 'yes',
        saida: `Warning: Permanently added '10.0.0.20' (ED25519) to the list of known hosts.
suporte@10.0.0.20's password: ••••••••••
Welcome to Ubuntu 24.04 LTS`,
        explicacao: 'O computador guardou a chave do servidor. Da próxima vez, ele confere sozinho e avisa se mudar. Depois da senha, você está dentro: o que digitar agora roda no servidor.',
        dica: 'A pergunta termina com (yes/no): responda yes.',
        promptDepois: 'suporte@srv-arquivos:~$',
      },
      {
        pedido: 'Confirme em que computador os comandos estão rodando agora.',
        comando: 'hostname',
        saida: 'srv-arquivos',
        explicacao: 'A resposta é srv-arquivos, não o computador da Ana: tudo o que você digita vai, criptografado, para o servidor, e a resposta volta pelo mesmo caminho.',
        dica: 'O comando que mostra o nome do computador é hostname.',
        promptDepois: 'suporte@srv-arquivos:~$',
      },
      {
        pedido: 'Terminou. Saia do servidor.',
        comando: 'exit',
        alternativas: ['logout'],
        saida: `logout
Connection to 10.0.0.20 closed.`,
        explicacao: 'A conexão fechou e o prompt voltou a ser o do computador da Ana. Sair sempre com exit evita deixar uma sessão aberta no servidor.',
        dica: 'A palavra para sair é exit.',
        promptDepois: 'C:\\Users\\ana>',
      },
    ],
  },
  portas: {
    prompt: 'PS C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'O Outlook não consegue enviar e-mails. Teste se a porta 587, a de envio, do servidor mail.daten.com.br responde.',
        comando: 'Test-NetConnection mail.daten.com.br -Port 587',
        alternativas: ['tnc mail.daten.com.br -port 587', 'Test-NetConnection -ComputerName mail.daten.com.br -Port 587'],
        saida: `ComputerName     : mail.daten.com.br
RemoteAddress    : 200.150.10.25
RemotePort       : 587
InterfaceAlias   : Ethernet
SourceAddress    : 192.168.1.37
TcpTestSucceeded : True`,
        explicacao: 'TcpTestSucceeded True: a conexão TCP abriu na porta 587. O servidor de envio está aceitando conexões, então o problema está na configuração do Outlook.',
        dica: 'Test-NetConnection, o nome do servidor e -Port 587.',
      },
      {
        pedido: 'Um programa antigo tenta enviar pela porta 25. Teste essa porta no mesmo servidor.',
        comando: 'Test-NetConnection mail.daten.com.br -Port 25',
        alternativas: ['tnc mail.daten.com.br -port 25', 'Test-NetConnection -ComputerName mail.daten.com.br -Port 25'],
        saida: `WARNING: TCP connect to (200.150.10.25 : 25) failed
ComputerName           : mail.daten.com.br
RemoteAddress          : 200.150.10.25
RemotePort             : 25
InterfaceAlias         : Ethernet
SourceAddress          : 192.168.1.37
PingSucceeded          : True
TcpTestSucceeded       : False`,
        explicacao: 'O servidor responde ao ping, mas a porta 25 não abre: ela fica fechada para quem está fora, porque é a porta que servidores usam entre si. O programa precisa usar a 587.',
        dica: 'O mesmo comando, trocando 587 por 25.',
      },
    ],
  },
  http: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'Veja só o cabeçalho da resposta do portal, sem baixar a página: o curl com a opção -I faz isso.',
        comando: 'curl -I https://portal.daten.com.br',
        alternativas: ['curl --head https://portal.daten.com.br', 'curl -i https://portal.daten.com.br'],
        saida: `HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Content-Length: 18342
Server: Microsoft-IIS/10.0
Date: Tue, 08 Dec 2026 12:40:11 GMT`,
        explicacao: '200 OK: a página existe e veio. O cabeçalho Server mostra que quem respondeu foi o IIS, o servidor web do Windows.',
        dica: 'curl, um espaço, -I e o endereço completo, com https://.',
      },
      {
        pedido: 'Agora peça o mesmo portal pelo endereço sem o s, http://, e veja o que o servidor responde.',
        comando: 'curl -I http://portal.daten.com.br',
        alternativas: ['curl --head http://portal.daten.com.br', 'curl -i http://portal.daten.com.br'],
        saida: `HTTP/1.1 301 Moved Permanently
Location: https://portal.daten.com.br/
Server: Microsoft-IIS/10.0
Content-Length: 0`,
        explicacao: '301: o servidor não entrega a página pelo http. Ele manda ir para o endereço do cabeçalho Location, o mesmo com https. O navegador faz isso sozinho.',
        dica: 'É o mesmo comando, trocando https:// por http://.',
      },
      {
        pedido: 'Um link antigo aponta para https://portal.daten.com.br/relatorio-2019. Teste se ele ainda existe.',
        comando: 'curl -I https://portal.daten.com.br/relatorio-2019',
        alternativas: ['curl --head https://portal.daten.com.br/relatorio-2019', 'curl -i https://portal.daten.com.br/relatorio-2019'],
        saida: `HTTP/1.1 404 Not Found
Content-Type: text/html; charset=utf-8
Server: Microsoft-IIS/10.0
Content-Length: 1245`,
        explicacao: '404: o site está no ar, mas esse caminho não existe mais. O link precisa ser atualizado.',
        dica: 'curl -I e o endereço do portal com /relatorio-2019 no fim.',
      },
    ],
  },
  hora: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'O login do Bruno falha com "relógio fora de sincronia". Veja de onde o computador dele pega a hora.',
        comando: 'w32tm /query /status',
        saida: `Indicador de Salto: 3(não sincronizado)
Estrato: 0 (não especificado)
Última Sincronização Bem-sucedida: 02/11/2026 08:03:11
Fonte: Local CMOS Clock
Intervalo de Sondagem: 10 (1024s)`,
        explicacao: 'Fonte Local CMOS Clock e última sincronização há mais de um mês: o computador está usando só o relógio da placa, que atrasa. Por isso o login recusa.',
        dica: 'w32tm, depois /query e /status.',
      },
      {
        pedido: 'Mande o computador acertar a hora agora com o servidor de hora.',
        comando: 'w32tm /resync',
        saida: `Enviando comando de ressincronização para o computador local
O comando foi concluído com êxito.`,
        explicacao: 'O computador perguntou a hora ao servidor de hora da rede e acertou o relógio. Agora o login funciona.',
        dica: 'w32tm com a opção /resync, de ressincronizar.',
      },
    ],
  },
  rotas: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'Veja a tabela de rotas do seu próprio computador, só a parte do IPv4.',
        comando: 'route print -4',
        alternativas: ['route print'],
        saida: `Rotas ativas:
Destino de rede    Máscara          Gateway         Interface      Custo
0.0.0.0            0.0.0.0          192.168.1.1     192.168.1.25      25
127.0.0.0          255.0.0.0        No vínculo      127.0.0.1        331
192.168.1.0        255.255.255.0    No vínculo      192.168.1.25     281
192.168.1.25       255.255.255.255  No vínculo      192.168.1.25     281`,
        explicacao: 'O computador também tem tabela de rotas. A linha 0.0.0.0 é a rota padrão: tudo que não é da rede local vai para o gateway 192.168.1.1. "No vínculo" quer dizer entrega direta, sem passar por roteador.',
        dica: 'route, um espaço, print e -4.',
      },
      {
        pedido: 'O sistema de estoque da filial, no 10.20.3.7, está lento. Veja por onde os pacotes passam até ele.',
        comando: 'tracert 10.20.3.7',
        saida: `Rastreando a rota para 10.20.3.7
com no máximo 30 saltos:

  1    <1 ms    <1 ms    <1 ms  192.168.1.1
  2    38 ms    41 ms    39 ms  10.0.0.2
  3    40 ms    39 ms    42 ms  10.20.3.7

Rastreamento concluído.`,
        explicacao: 'O pacote sai pelo roteador da matriz (192.168.1.1), que pela tabela dele manda para 10.0.0.2, o roteador da filial. O tempo pula de menos de 1 ms para 38 ms no salto 2: a demora está na ligação entre a matriz e a filial.',
        dica: 'tracert e o endereço 10.20.3.7.',
      },
    ],
  },
  wifi: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'A Ana reclama que o Wi-Fi está lento. Veja os dados da conexão sem fio do notebook dela.',
        comando: 'netsh wlan show interfaces',
        saida: `Nome                   : Wi-Fi
Estado                 : conectado
SSID                   : Daten-Corp
BSSID                  : 4c:5e:0c:a1:22:10
Tipo de rádio          : 802.11ax
Faixa                  : 5 GHz
Canal                  : 36
Taxa de recepção (Mbps): 172
Sinal                  : 62%`,
        explicacao: 'Ela está na rede Daten-Corp, em 5 GHz, canal 36, com sinal de 62%. Sinal abaixo de uns 70% já derruba a velocidade: provavelmente ela está longe do ponto de acesso ou atrás de paredes.',
        dica: 'netsh, depois wlan, show e interfaces.',
      },
      {
        pedido: 'Agora veja as redes que o notebook enxerga em volta e em que canal cada uma está.',
        comando: 'netsh wlan show networks mode=bssid',
        saida: `SSID 1 : Daten-Corp
    BSSID 1   : 4c:5e:0c:a1:22:10   Sinal: 62%   Canal: 36
    BSSID 2   : 4c:5e:0c:a1:22:30   Sinal: 88%   Canal: 44
SSID 2 : Daten-Visitantes
    BSSID 1   : 4c:5e:0c:a1:22:11   Sinal: 60%   Canal: 6
SSID 3 : Loja-Vizinha
    BSSID 1   : 9a:10:2b:7f:00:01   Sinal: 55%   Canal: 6`,
        explicacao: 'A Daten-Corp tem dois pontos de acesso (dois BSSID): o do canal 44 chega com 88%, bem melhor que o de 62% em que ela está. Aproximar ou deixar o notebook trocar de ponto de acesso resolve.',
        dica: 'O mesmo começo, netsh wlan show, depois networks e mode=bssid.',
      },
    ],
  },
  vpn: {
    prompt: 'C:\\Users\\ana>',
    missoes: [
      {
        pedido: 'A Ana está trabalhando de casa, com a VPN ligada. Veja os endereços do notebook dela.',
        comando: 'ipconfig',
        saida: `Adaptador de Rede sem Fio Wi-Fi:
   Endereço IPv4. . . . . . . . : 192.168.0.12
   Máscara de Sub-rede. . . . . : 255.255.255.0
   Gateway Padrão . . . . . . . : 192.168.0.1

Adaptador VPN Daten:
   Endereço IPv4. . . . . . . . : 10.8.0.14
   Máscara de Sub-rede. . . . . : 255.255.255.0`,
        explicacao: 'O notebook tem dois endereços: 192.168.0.12, da rede da casa, e 10.8.0.14, do adaptador da VPN, que é um endereço da rede da empresa. Para os sistemas da Daten, é como se ela estivesse lá dentro.',
        dica: 'O comando que mostra os endereços do Windows, sem nada depois.',
      },
      {
        pedido: 'Agora veja o caminho até o servidor de arquivos da empresa, 10.0.0.20.',
        comando: 'tracert 10.0.0.20',
        saida: `Rastreando a rota para 10.0.0.20
com no máximo 30 saltos:

  1    24 ms    23 ms    25 ms  10.8.0.1
  2    25 ms    24 ms    26 ms  10.0.0.20

Rastreamento concluído.`,
        explicacao: 'O primeiro salto é 10.8.0.1, a outra ponta do túnel, já dentro da empresa. Os roteadores da internet no meio do caminho nem aparecem: os pacotes passaram por eles dentro do túnel, embrulhados e criptografados.',
        dica: 'tracert e o endereço 10.0.0.20.',
      },
      {
        pedido: 'E um site qualquer da internet, como o 8.8.8.8? Veja se ele também passa pela VPN.',
        comando: 'tracert 8.8.8.8',
        saida: `Rastreando a rota para dns.google [8.8.8.8]
com no máximo 30 saltos:

  1     2 ms     1 ms     2 ms  192.168.0.1
  2     9 ms     8 ms     9 ms  100.70.0.1
  3    15 ms    14 ms    15 ms  dns.google [8.8.8.8]

Rastreamento concluído.`,
        explicacao: 'Esse saiu direto pelo roteador da casa, 192.168.0.1, sem passar pela VPN. Só o tráfego para a empresa vai pelo túnel; o resto vai direto. Isso se chama túnel dividido.',
        dica: 'tracert e o endereço 8.8.8.8.',
      },
    ],
  },
  varredura: {
    prompt: 'C:\\Users\\ti>',
    missoes: [
      {
        pedido: 'Você é da TI e, com autorização, vai conferir quais portas do portal da empresa respondem para a internet. Rode a varredura no 200.150.10.20.',
        comando: 'nmap 200.150.10.20',
        saida: `Relatório de portas para portal.daten.com.br (200.150.10.20)
PORTA      ESTADO     SERVIÇO
22/tcp     filtrada   ssh
80/tcp     aberta     http
443/tcp    aberta     https
3389/tcp   aberta     acesso remoto

Varredura concluída: 1 endereço, 4 portas de interesse.`,
        explicacao: '80 e 443 abertas é o esperado num site. Filtrada quer dizer que o firewall não deixou nem saber. Mas a 3389, do acesso remoto do Windows, está aberta para a internet inteira: é por ela que golpistas tentam entrar. Precisa ser fechada no firewall.',
        dica: 'nmap, um espaço e o endereço do portal.',
      },
      {
        pedido: 'O firewall foi corrigido. Confira só a porta 3389.',
        comando: 'nmap -p 3389 200.150.10.20',
        alternativas: ['nmap 200.150.10.20 -p 3389'],
        saida: `Relatório de portas para portal.daten.com.br (200.150.10.20)
PORTA      ESTADO     SERVIÇO
3389/tcp   filtrada   acesso remoto`,
        explicacao: 'Agora a 3389 aparece como filtrada: o firewall descarta as tentativas. Quem precisa do acesso remoto entra pela VPN, e não direto pela internet.',
        dica: 'nmap, a opção -p com o número da porta e o endereço.',
      },
    ],
  },
};
