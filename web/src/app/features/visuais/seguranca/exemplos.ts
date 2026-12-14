import type { Exemplo } from '../exemplos';

/**
 * Exemplos das cenas de seguranca para a galeria (/dev/visuais): as cenas dos cursos phishing-basico e
 * senhas-e-dois-fatores, com os mesmos dados do visual: de cada tela.
 */
export const EXEMPLOS_SEGURANCA: readonly Exemplo[] = [
  {
    titulo: "caixa-email: Phishing 01 · O truque é com pessoas, não com máquinas",
    visual: {
      componente: "caixa-email",
      titulo: "Cinco e-mails, cinco gatilhos",
      conta: "marcos@daten.com.br",
      modo: "sinais",
      emails: [
        {
          id: "bloqueio",
          nome: "Microsoft 365",
          endereco: "no-reply@m365-seguranca.com",
          assunto: "Aviso: bloqueio da sua conta",
          hora: "10:02",
          externo: true,
          legitimo: false,
          corpo: [
            "Sua conta será bloqueada em 2 horas por falta de verificação.",
            "{{verificar}}"
          ],
          links: [
            {
              id: "verificar",
              texto: "Verificar agora",
              destino: "https://m365-seguranca.com/verificar",
              botao: true,
              marca: "Microsoft 365"
            }
          ],
          sinais: [
            {
              tipo: "urgencia",
              trecho: "Sua conta será bloqueada em 2 horas",
              explicacao: "O prazo curto quer que você aja sem pensar."
            }
          ]
        },
        {
          id: "diretor",
          nome: "Paula, secretaria da diretoria",
          endereco: "paula.diretoria@daten-adm.com",
          assunto: "Pagamento para hoje",
          hora: "09:50",
          externo: true,
          legitimo: false,
          corpo: [
            "O diretor pediu que este pagamento saia hoje. Ele está em reunião o dia todo, então resolva comigo por aqui."
          ],
          sinais: [
            {
              tipo: "autoridade",
              trecho: "O diretor pediu que este pagamento saia hoje",
              explicacao: "O cargo alto é usado para você obedecer sem conferir."
            }
          ]
        },
        {
          id: "virus",
          nome: "Central de Segurança",
          endereco: "alerta@protecao-pc.net",
          assunto: "Acesso indevido detectado",
          hora: "09:31",
          externo: true,
          legitimo: false,
          corpo: [
            "Identificamos acesso indevido no seu computador. Ligue agora para o suporte técnico, no 0800 591 2210."
          ],
          sinais: [
            {
              tipo: "medo",
              trecho: "Identificamos acesso indevido no seu computador",
              explicacao: "O susto leva ao pânico, e quem está em pânico liga sem conferir."
            }
          ]
        },
        {
          id: "plr",
          nome: "RH Benefícios",
          endereco: "beneficios@rh-daten.com.br",
          assunto: "PLR disponível para resgate",
          hora: "09:12",
          externo: true,
          legitimo: false,
          corpo: [
            "Você tem R$ 850 de PLR a resgatar. Informe seus dados no formulário.",
            "{{formulario}}"
          ],
          links: [
            {
              id: "formulario",
              texto: "Abrir o formulário",
              destino: "https://rh-daten.com.br/plr",
              botao: true,
              marca: "RH Daten"
            }
          ],
          sinais: [
            {
              tipo: "recompensa",
              trecho: "Você tem R$ 850 de PLR a resgatar",
              explicacao: "A vontade do prêmio faz preencher rápido."
            }
          ]
        },
        {
          id: "lista",
          nome: "Comunicação Interna",
          endereco: "comunicacao@daten-intranet.com",
          assunto: "Confidencial: lista de dezembro",
          hora: "08:47",
          externo: true,
          legitimo: false,
          corpo: [
            "Veja a lista de demissões de dezembro no anexo. Não compartilhe.",
            "{{planilha}}"
          ],
          anexos: [
            {
              id: "planilha",
              nome: "lista_dezembro.xlsm",
              tamanho: "84 KB"
            }
          ],
          sinais: [
            {
              tipo: "curiosidade",
              trecho: "Veja a lista de demissões de dezembro",
              explicacao: "O assunto proibido faz clicar só para saber."
            }
          ]
        },
        {
          id: "lara",
          nome: "Lara Mendes",
          endereco: "lara.mendes@daten.com.br",
          assunto: "Fechamento de novembro",
          hora: "Ontem",
          lido: true,
          legitimo: true,
          corpo: [
            "Marcos, o fechamento de novembro está na pasta do financeiro. Confere os valores das assistências até sexta?"
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Phishing 01 · O que o golpista quer de você",
    visual: {
      componente: "fluxo",
      titulo: "O caminho de uma isca de senha",
      rotulo: "Clicou e digitou",
      nos: [
        {
          id: "marcos",
          tipo: "pessoa",
          rotulo: "Marcos",
          detalhe: "contas a pagar",
          x: 10,
          y: 55
        },
        {
          id: "email",
          tipo: "email",
          rotulo: "E-mail da falsa TI",
          detalhe: "suporte@daten-ti.com",
          x: 36,
          y: 18
        },
        {
          id: "pagina",
          tipo: "site",
          rotulo: "Página de login falsa",
          detalhe: "daten-ti.com",
          x: 58,
          y: 58
        },
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          x: 88,
          y: 82
        },
        {
          id: "m365",
          tipo: "nuvem",
          rotulo: "Microsoft 365 da Daten",
          detalhe: "e-mail do Marcos",
          x: 88,
          y: 20
        },
        {
          id: "ti",
          tipo: "suporte",
          rotulo: "Segurança da TI",
          x: 32,
          y: 86
        }
      ],
      passos: [
        {
          texto: "O golpista envia um e-mail se passando pela equipe de TI da empresa, com um link falso pedindo para revalidar o acesso.",
          destaque: "email",
          mensagens: [
            {
              de: "email",
              para: "marcos",
              rotulo: "Revalidar acesso",
              icone: "link",
              tom: "aviso"
            }
          ]
        },
        {
          texto: "O Marcos acha que o e-mail é de alguém conhecido e clica no link. Abre uma página igual à que ele usa todo dia no trabalho.",
          destaque: "pagina",
          estados: {
            pagina: "ativo"
          },
          mensagens: [
            {
              de: "marcos",
              para: "pagina",
              rotulo: "clique",
              icone: "link"
            }
          ]
        },
        {
          texto: "Ele digita o e-mail e a senha, achando que é o mesmo site que acessa todos os dias. A página mostra um erro.",
          destaque: "pagina",
          mensagens: [
            {
              de: "marcos",
              para: "pagina",
              rotulo: "e-mail e senha",
              icone: "senha",
              tom: "risco"
            },
            {
              de: "pagina",
              para: "marcos",
              rotulo: "erro, tente mais tarde",
              icone: "alerta"
            }
          ]
        },
        {
          texto: "Mas, por trás da página, o golpista já recebeu as informações do Marcos: o e-mail e a senha.",
          destaque: "golpista",
          mensagens: [
            {
              de: "pagina",
              para: "golpista",
              rotulo: "senha do Marcos",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Agora o golpista entra no e-mail do Marcos com a senha dele. E vai usar esse e-mail para tentar tirar informações da empresa.",
          destaque: "m365",
          estados: {
            m365: "comprometido",
            marcos: "comprometido"
          },
          detalhes: {
            m365: "invadido"
          },
          mensagens: [
            {
              de: "golpista",
              para: "m365",
              rotulo: "login com a senha",
              icone: "senha",
              tom: "risco"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Conferiu o link",
          passos: [
            {
              texto: "O golpista envia o mesmo e-mail falso, pedindo para revalidar o acesso.",
              destaque: "email",
              mensagens: [
                {
                  de: "email",
                  para: "marcos",
                  rotulo: "Revalidar acesso",
                  icone: "link",
                  tom: "aviso"
                }
              ]
            },
            {
              texto: "Desta vez, antes de clicar, o Marcos confere para onde o link leva. O endereço é daten-ti.com, e não daten.com.br, que é o site verdadeiro da empresa.",
              destaque: "pagina",
              estados: {
                pagina: "alerta"
              },
              detalhes: {
                pagina: "domínio falso"
              },
              cortes: [
                "marcos>pagina"
              ],
              mensagens: [
                {
                  de: "marcos",
                  para: "pagina",
                  rotulo: "conferir o destino",
                  icone: "busca",
                  tom: "aviso"
                }
              ]
            },
            {
              texto: "Ele não digita nada e avisa a equipe de Segurança da TI, reportando o e-mail.",
              destaque: "ti",
              estados: {
                marcos: "protegido"
              },
              mensagens: [
                {
                  de: "marcos",
                  para: "ti",
                  rotulo: "e-mail reportado",
                  icone: "email",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "A TI bloqueia esse endereço para toda a empresa. A senha do Marcos nunca saiu do notebook dele.",
              destaque: "pagina",
              estados: {
                pagina: "bloqueado",
                m365: "protegido"
              },
              mensagens: [
                {
                  de: "ti",
                  para: "pagina",
                  rotulo: "domínio bloqueado",
                  icone: "bloqueio",
                  tom: "ok"
                }
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 01 · Golpe genérico e golpe sob medida",
    visual: {
      componente: "caixa-email",
      titulo: "Qual destes foi feito para a Daten?",
      conta: "marcos@daten.com.br",
      modo: "sinais",
      abrir: "sob-medida",
      emails: [
        {
          id: "sob-medida",
          nome: "Assistência Técnica Norte",
          endereco: "financeiro@assistencia-tecnica-norte.net",
          assunto: "Atualização de dados bancários antes de quinta",
          hora: "11:20",
          externo: true,
          legitimo: false,
          corpo: [
            "Oi, Marcos, tudo bem?",
            "Como combinado com a Lara, mudamos de banco. Atualize a conta antes do pagamento de quinta dos reparos em garantia de novembro.",
            "Abraço, equipe financeira"
          ],
          sinais: [
            {
              tipo: "informacao-publica",
              trecho: "Oi, Marcos",
              explicacao: "Seu nome e cargo estão no LinkedIn. Saber quem você é não prova nada."
            },
            {
              tipo: "informacao-publica",
              trecho: "Como combinado com a Lara",
              explicacao: "A Lara aparece no LinkedIn como coordenadora financeira da Daten. O golpista cita gente real para parecer rotina."
            },
            {
              tipo: "informacao-publica",
              trecho: "reparos em garantia de novembro",
              explicacao: "A lista de assistências credenciadas está no site da Daten. Assunto real não é prova."
            },
            {
              tipo: "remetente",
              explicacao: "O domínio é assistencia-tecnica-norte.net. O que vale é conferir o domínio e confirmar pelo telefone do cadastro."
            }
          ]
        },
        {
          id: "generico",
          nome: "Banco Central de Cartões",
          endereco: "aviso@cartoes-desbloqueio.top",
          assunto: "Prezado cliente, seu cartão foi bloqueado",
          hora: "07:58",
          externo: true,
          legitimo: false,
          corpo: [
            "Prezado cliente,",
            "Seu cartão foi bloqueado por motivo de segurança. Clique aqui para desbloquar imediatamente.",
            "{{desbloquear}}"
          ],
          links: [
            {
              id: "desbloquear",
              texto: "Desbloquear cartão",
              destino: "https://cartoes-desbloqueio.top/cliente",
              botao: true,
              marca: "Banco"
            }
          ],
          sinais: [
            {
              tipo: "saudacao",
              trecho: "Prezado cliente",
              explicacao: "Saudação genérica: o mesmo texto foi para milhares de pessoas."
            },
            {
              tipo: "erro",
              trecho: "desbloquar",
              explicacao: "Erro de português, comum no golpe genérico e raro no sob medida."
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Phishing 01 · Na Daten",
    visual: {
      componente: "fluxo",
      titulo: "O boleto da assistência que não existia",
      rotulo: "Pagou sem conferir",
      nos: [
        {
          id: "site",
          tipo: "site",
          rotulo: "Site da Daten",
          detalhe: "lista de credenciadas",
          x: 12,
          y: 20
        },
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          x: 12,
          y: 78
        },
        {
          id: "marcos",
          tipo: "pessoa",
          rotulo: "Marcos",
          detalhe: "contas a pagar",
          x: 50,
          y: 50
        },
        {
          id: "assistencia",
          tipo: "empresa",
          rotulo: "Assistência credenciada",
          detalhe: "telefone do cadastro",
          x: 88,
          y: 20
        },
        {
          id: "banco",
          tipo: "banco",
          rotulo: "Banco",
          x: 88,
          y: 78
        }
      ],
      passos: [
        {
          texto: "O golpista lê no site da Daten a lista de assistências credenciadas por cidade: informação pública.",
          destaque: "site",
          mensagens: [
            {
              de: "site",
              para: "golpista",
              rotulo: "nomes reais",
              icone: "dados"
            }
          ]
        },
        {
          texto: "Ele manda ao contas a pagar um boleto com o nome da assistência e reparos em garantia de verdade, mas de outro domínio.",
          destaque: "marcos",
          mensagens: [
            {
              de: "golpista",
              para: "marcos",
              rotulo: "boleto de outro domínio",
              icone: "email",
              tom: "aviso"
            }
          ]
        },
        {
          texto: "Se o boleto é pago, o dinheiro sai da Daten para uma conta que não é da assistência.",
          destaque: "banco",
          mensagens: [
            {
              de: "marcos",
              para: "banco",
              rotulo: "pagamento",
              icone: "dinheiro",
              tom: "risco"
            },
            {
              de: "banco",
              para: "golpista",
              rotulo: "dinheiro",
              icone: "dinheiro",
              tom: "risco"
            }
          ],
          estados: {
            golpista: "ativo",
            marcos: "comprometido"
          }
        },
        {
          texto: "A assistência nunca mandou boleto. Citar fornecedor real não prova nada.",
          destaque: "assistencia",
          estados: {
            assistencia: "alerta"
          },
          detalhes: {
            assistencia: "não mandou nada"
          }
        }
      ],
      alternativas: [
        {
          rotulo: "Ligou para o cadastro",
          passos: [
            {
              texto: "O golpista lê no site da Daten a lista de assistências credenciadas por cidade: informação pública.",
              destaque: "site",
              mensagens: [
                {
                  de: "site",
                  para: "golpista",
                  rotulo: "nomes reais",
                  icone: "dados"
                }
              ]
            },
            {
              texto: "O boleto chega com nome e reparos de verdade, mas de outro domínio.",
              destaque: "marcos",
              mensagens: [
                {
                  de: "golpista",
                  para: "marcos",
                  rotulo: "boleto de outro domínio",
                  icone: "email",
                  tom: "aviso"
                }
              ]
            },
            {
              texto: "O valor não bate com o fechamento do mês. Marcos liga para o telefone do cadastro da assistência, não para o do e-mail.",
              destaque: "assistencia",
              mensagens: [
                {
                  de: "marcos",
                  para: "assistencia",
                  rotulo: "telefone do cadastro",
                  icone: "ligacao",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "\"Não mandamos boleto nenhum.\" O pagamento não sai, e o golpe morre ali.",
              destaque: "marcos",
              estados: {
                marcos: "protegido",
                golpista: "bloqueado"
              },
              cortes: [
                "marcos>banco"
              ],
              mensagens: [
                {
                  de: "assistencia",
                  para: "marcos",
                  rotulo: "não mandamos boleto",
                  icone: "ok",
                  tom: "ok"
                }
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 01 · Pare, confira, confirme",
    visual: {
      componente: "caixa-email",
      titulo: "Pare, confira, confirme: experimente cada saída",
      conta: "marcos@daten.com.br",
      modo: "sinais",
      abrir: "boleto",
      emails: [
        {
          id: "boleto",
          nome: "Assistência Técnica Norte",
          endereco: "financeiro@assistencia-norte-daten.com",
          assunto: "Boleto reparos em garantia - novembro",
          hora: "10:12",
          externo: true,
          legitimo: false,
          corpo: [
            "Prezado Marcos, segue o boleto dos reparos em garantia de novembro.",
            "O vencimento é hoje, até as 15h. Depois disso incide multa de 10%.",
            "Qualquer dúvida, ligue para (92) 98144-2270.",
            "{{boleto}}"
          ],
          anexos: [
            {
              id: "boleto",
              nome: "boleto_novembro.pdf",
              tamanho: "112 KB",
              acao: "pagar"
            }
          ],
          sinais: [
            {
              tipo: "urgencia",
              rotulo: "Pare: urgência",
              trecho: "O vencimento é hoje, até as 15h",
              explicacao: "O prazo apertado é o gatilho. É a hora de parar, não de correr."
            },
            {
              tipo: "remetente",
              rotulo: "Confira: domínio",
              explicacao: "O domínio é assistencia-norte-daten.com: nem da assistência nem da Daten."
            },
            {
              tipo: "pedido",
              rotulo: "Confirme: o telefone é do e-mail",
              trecho: "ligue para (92) 98144-2270",
              explicacao: "Esse número veio na mensagem: se ela é falsa, ele atende o golpista. Confirme pelo telefone do cadastro."
            }
          ],
          acoes: [
            {
              id: "pagar",
              rotulo: "Pagar o boleto",
              cena: "pagamento",
              valor: "R$ 4.870,00",
              beneficiario: "Conta de terceiro · Banco Digital S.A.",
              tom: "risco",
              titulo: "O dinheiro foi para o golpista",
              texto: "O boleto paga uma conta que não é da assistência. Desfazer um pagamento para a conta errada pode ser impossível."
            },
            {
              rotulo: "Ligar para o número do e-mail",
              cena: "ligacao",
              numero: "(92) 98144-2270",
              fala: "Pode pagar, está tudo certo, é o boleto de novembro mesmo.",
              tom: "risco",
              titulo: "Você confirmou com o golpista",
              texto: "O telefone veio na própria mensagem. Se o e-mail é falso, quem atende também é."
            },
            {
              rotulo: "Ligar para o telefone do cadastro",
              cena: "ligacao",
              numero: "(92) 3622-1100",
              fala: "Boleto? Não mandamos boleto nenhum, Marcos!",
              tom: "ok",
              titulo: "Golpe desmontado em dois minutos",
              texto: "O contato que você já tinha antes da mensagem é o único que o golpista não controla."
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 02 · Cinco lugares para olhar",
    visual: {
      componente: "caixa-email",
      titulo: "Um e-mail, cinco lugares para olhar",
      conta: "marcos@daten.com.br",
      modo: "sinais",
      ocultarExtensoes: true,
      abrir: "dados",
      emails: [
        {
          id: "dados",
          nome: "RH Daten",
          endereco: "rh@daten-beneficios.com",
          assunto: "Atualize seus dados bancários até amanhã",
          hora: "08:32",
          externo: true,
          legitimo: false,
          corpo: [
            "Olá, colaborador.",
            "Estamos migrando a folha para um novo banco. Atualize agência, conta e a senha do portal até amanhã, ou o salário de dezembro fica retido.",
            "{{cadastro}}",
            "Se preferir, preencha o formulário anexo e devolva por aqui.",
            "{{formulario}}"
          ],
          links: [
            {
              id: "cadastro",
              texto: "Atualizar cadastro",
              destino: "https://rh.daten.com.br.cadastro-online.net/dados",
              botao: true,
              marca: "Portal do RH"
            }
          ],
          anexos: [
            {
              id: "formulario",
              nome: "Formulario_RH.docm",
              tamanho: "64 KB"
            }
          ],
          sinais: [
            {
              tipo: "remetente",
              rotulo: "1. Remetente",
              explicacao: "O domínio é daten-beneficios.com, não daten.com.br. O nome \"RH Daten\" qualquer um escolhe."
            },
            {
              tipo: "link",
              rotulo: "2. Link",
              link: "cadastro",
              explicacao: "O destino é de cadastro-online.net. \"rh.daten.com.br\" no começo é só enfeite."
            },
            {
              tipo: "anexo",
              rotulo: "3. Anexo",
              anexo: "formulario",
              explicacao: ".docm é um documento com macro: pede \"Habilitar conteúdo\" para rodar um programa."
            },
            {
              tipo: "pedido",
              rotulo: "4. Pedido",
              trecho: "Atualize agência, conta e a senha do portal",
              explicacao: "Pede dados bancários e senha. O RH nunca pede senha, nem por e-mail nem por formulário."
            },
            {
              tipo: "urgencia",
              rotulo: "5. Tom",
              trecho: "ou o salário de dezembro fica retido",
              explicacao: "Prazo e ameaça: o tom quer que você aja antes de conferir."
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 02 · O nome não vale nada",
    visual: {
      componente: "caixa-email",
      titulo: "Mesmo nome, endereços diferentes",
      conta: "marcos@daten.com.br",
      modo: "classificar",
      emails: [
        {
          id: "ti-certo",
          nome: "TI Daten",
          endereco: "suporte@daten.com.br",
          assunto: "Manutenção da VPN no sábado",
          hora: "11:05",
          legitimo: true,
          veredito: "Legítimo. O endereço termina em daten.com.br e o aviso não pede nada.",
          corpo: [
            "No sábado, das 8h às 12h, a VPN ficará fora do ar para manutenção. Não é preciso fazer nada.",
            "Equipe de TI"
          ]
        },
        {
          id: "ti-gmail",
          nome: "TI Daten",
          endereco: "ti.daten.suporte@gmail.com",
          assunto: "Confirme seu usuário para a manutenção",
          hora: "10:58",
          externo: true,
          legitimo: false,
          veredito: "Golpe. A TI da Daten não usa Gmail: empresa manda e-mail do próprio domínio.",
          corpo: [
            "Para não perder o acesso depois da manutenção, responda com seu usuário e senha.",
            "Equipe de TI"
          ]
        },
        {
          id: "rh-falso",
          nome: "RH Daten",
          endereco: "rh@daten-beneficios.com",
          assunto: "Seu informe de rendimentos",
          hora: "09:40",
          externo: true,
          legitimo: false,
          veredito: "Golpe. daten-beneficios.com é outro domínio, que qualquer um pode registrar.",
          corpo: [
            "Seu informe de rendimentos está disponível. Acesse com sua senha da rede para baixar."
          ]
        },
        {
          id: "lara",
          nome: "Lara (Garantia)",
          endereco: "lara.garantia@daten.com.br",
          assunto: "Laudos de garantia da semana",
          hora: "Ontem",
          lido: true,
          legitimo: true,
          veredito: "Legítimo. O endereço termina em daten.com.br, e o assunto é do dia a dia dela.",
          corpo: [
            "Segue a lista dos laudos de garantia da semana para conferência."
          ]
        }
      ]
    },
  },
  {
    titulo: "leitor-dominio: Phishing 02 · Lendo o domínio de trás para a frente",
    visual: {
      componente: "leitor-dominio",
      titulo: "Quem é o dono?",
      oficial: "daten.com.br",
      enderecos: [
        "nf@daten.com.br",
        "nf@fiscal.daten.com.br",
        {
          endereco: "nf@daten.com.br.notas-fiscais.app",
          nota: "O nome da Daten está no começo, só enfeitando. O dono é notas-fiscais.app."
        },
        {
          endereco: "nf@daten-notas.com.br",
          nota: "Parece da Daten, mas daten-notas é outro nome, registrado por outra pessoa."
        }
      ]
    },
  },
  {
    titulo: "leitor-dominio: Phishing 02 · Os domínios sósias",
    visual: {
      componente: "leitor-dominio",
      titulo: "Letra por letra",
      oficial: "daten.com.br",
      modo: "comparar",
      enderecos: [
        {
          endereco: "datem.com.br",
          nota: "Um m no lugar do n."
        },
        {
          endereco: "rnicrosoft.com",
          oficial: "microsoft.com",
          nota: "r e n juntos parecem um m."
        },
        {
          endereco: "daten.com",
          nota: "Falta o .br. É outra terminação, de outro dono."
        },
        {
          endereco: "daten-br.com",
          nota: "Hífen e ordem trocada."
        },
        {
          endereco: "dat3n.com.br",
          nota: "Um número no lugar da letra."
        },
        "daten.com.br"
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 02 · O texto do link mente",
    visual: {
      componente: "caixa-email",
      titulo: "O que o link mostra e para onde ele leva",
      conta: "marcos@daten.com.br",
      modo: "sinais",
      abrir: "portal",
      emails: [
        {
          id: "portal",
          nome: "Comunicação Daten",
          endereco: "comunicacao@daten.com.br",
          assunto: "Novos treinamentos no portal",
          hora: "10:30",
          legitimo: true,
          corpo: [
            "Os treinamentos de dezembro já estão disponíveis.",
            "{{acessar}}"
          ],
          links: [
            {
              id: "acessar",
              texto: "Acessar o Portal",
              destino: "https://portal.daten.com.br/",
              botao: true
            }
          ]
        },
        {
          id: "falso",
          nome: "Portal Daten",
          endereco: "avisos@portal-daten.com",
          assunto: "Sua senha do portal expira hoje",
          hora: "10:12",
          externo: true,
          legitimo: false,
          corpo: [
            "Sua senha do portal expira hoje. Entre pelo endereço oficial para renovar.",
            "{{oficial}}"
          ],
          links: [
            {
              id: "oficial",
              texto: "https://portal.daten.com.br",
              destino: "https://portal-daten.com/entrar",
              marca: "Portal Daten"
            }
          ],
          sinais: [
            {
              tipo: "link",
              link: "oficial",
              explicacao: "O texto mostra portal.daten.com.br, mas o destino é portal-daten.com. O texto do link pode ser qualquer coisa."
            }
          ]
        },
        {
          id: "boleto",
          nome: "Cobrança",
          endereco: "cobranca@pagamentos-online.net",
          assunto: "Boleto em aberto",
          hora: "09:20",
          externo: true,
          legitimo: false,
          corpo: [
            "Identificamos um boleto em aberto em nome da Daten.",
            "{{ver}}"
          ],
          links: [
            {
              id: "ver",
              texto: "Ver boleto",
              destino: "https://bit.ly/3xYk9Qa",
              botao: true,
              marca: "Boleto"
            }
          ],
          sinais: [
            {
              tipo: "encurtador",
              link: "ver",
              explicacao: "bit.ly é um encurtador: esconde o destino. Num e-mail de cobrança, já é motivo para não clicar."
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 02 · Anexos que mordem",
    visual: {
      componente: "caixa-email",
      titulo: "O nome que o Windows mostra e o tipo de verdade",
      conta: "marcos@daten.com.br",
      modo: "sinais",
      ocultarExtensoes: true,
      abrir: "boleto",
      emails: [
        {
          id: "boleto",
          nome: "Financeiro Embalagens Sul",
          endereco: "financeiro@embalagens-sul.net",
          assunto: "Boleto de dezembro",
          hora: "14:10",
          externo: true,
          legitimo: false,
          corpo: [
            "Segue o boleto de dezembro.",
            "{{exe}}"
          ],
          anexos: [
            {
              id: "exe",
              nome: "boleto.pdf.exe",
              tamanho: "1,2 MB"
            }
          ],
          sinais: [
            {
              tipo: "anexo",
              anexo: "exe",
              explicacao: "A última terminação é .exe: é um programa, não um PDF. Abrir instala o que o golpista quiser."
            }
          ]
        },
        {
          id: "nota",
          nome: "Fiscal Fornecedor",
          endereco: "nfe@notas-emissor.com",
          assunto: "NF-2291 emitida",
          hora: "13:44",
          externo: true,
          legitimo: false,
          corpo: [
            "A nota fiscal 2291 foi emitida. Veja o anexo.",
            "{{html}}"
          ],
          anexos: [
            {
              id: "html",
              nome: "NF-2291.html",
              tamanho: "18 KB"
            }
          ],
          sinais: [
            {
              tipo: "anexo",
              anexo: "html",
              explicacao: ".html é uma página: abre um login falso no navegador."
            }
          ]
        },
        {
          id: "pedido",
          nome: "Compras Cliente Sul",
          endereco: "compras@clientesul-pedidos.com",
          assunto: "Pedido de compra 8812",
          hora: "11:02",
          externo: true,
          legitimo: false,
          corpo: [
            "Segue nosso pedido. Para ver os itens, clique em Habilitar conteúdo.",
            "{{docm}}"
          ],
          anexos: [
            {
              id: "docm",
              nome: "pedido.docm",
              tamanho: "92 KB"
            }
          ],
          sinais: [
            {
              tipo: "anexo",
              anexo: "docm",
              explicacao: ".docm tem macro: \"Habilitar conteúdo\" roda um programa. Um pedido de verdade não precisa disso."
            }
          ]
        },
        {
          id: "pix",
          nome: "Cliente",
          endereco: "cliente.pagamentos@outlook.com",
          assunto: "Comprovante do Pix",
          hora: "10:50",
          externo: true,
          legitimo: false,
          corpo: [
            "Segue o comprovante.",
            "{{zip}}"
          ],
          anexos: [
            {
              id: "zip",
              nome: "comprovante.zip",
              tamanho: "640 KB"
            }
          ],
          sinais: [
            {
              tipo: "anexo",
              anexo: "zip",
              explicacao: ".zip compactado pode esconder um programa dentro."
            }
          ]
        },
        {
          id: "cv",
          nome: "Candidato",
          endereco: "joao.candidato@gmail.com",
          assunto: "Currículo para a vaga de técnico",
          hora: "09:15",
          externo: true,
          legitimo: false,
          corpo: [
            "Segue meu currículo.",
            "{{iso}}"
          ],
          anexos: [
            {
              id: "iso",
              nome: "curriculo.iso",
              tamanho: "2,8 MB"
            }
          ],
          sinais: [
            {
              tipo: "anexo",
              anexo: "iso",
              explicacao: ".iso monta um disco, com programa dentro. Currículo vem em PDF ou Word."
            }
          ]
        },
        {
          id: "lara",
          nome: "Lara Mendes",
          endereco: "lara.mendes@daten.com.br",
          assunto: "Fechamento de novembro",
          hora: "Ontem",
          lido: true,
          legitimo: true,
          corpo: [
            "Marcos, segue a planilha do fechamento, como combinamos na reunião.",
            "{{xlsx}}"
          ],
          anexos: [
            {
              id: "xlsx",
              nome: "fechamento_novembro.xlsx",
              tamanho: "48 KB"
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 02 · Na Daten",
    visual: {
      componente: "caixa-email",
      titulo: "O boleto da assistência, olhado de perto",
      conta: "contaspagar@daten.com.br",
      modo: "sinais",
      abrir: "boleto",
      emails: [
        {
          id: "boleto",
          nome: "Assistência Técnica Norte",
          endereco: "cobranca@daten-assistencias.com",
          assunto: "Boleto reparos em garantia - novembro",
          hora: "10:12",
          externo: true,
          legitimo: false,
          corpo: [
            "Prezados, segue o boleto dos reparos em garantia de novembro. Pagamento hoje.",
            "Após as 15h, multa de 10%.",
            "{{via}}",
            "{{arquivo}}"
          ],
          links: [
            {
              id: "via",
              texto: "Emitir 2ª via",
              destino: "https://boletos.daten.com.br.pagamento-rapido.net/2291",
              botao: true,
              marca: "Boletos Daten"
            }
          ],
          anexos: [
            {
              id: "arquivo",
              nome: "boleto_2291.pdf.html",
              tamanho: "38 KB"
            }
          ],
          sinais: [
            {
              tipo: "remetente",
              explicacao: "daten-assistencias.com não é da Daten nem da assistência."
            },
            {
              tipo: "link",
              link: "via",
              explicacao: "O dono do link é pagamento-rapido.net. O nome da Daten está no começo, enfeitando."
            },
            {
              tipo: "anexo",
              anexo: "arquivo",
              explicacao: "É .html, uma página falsa, não um PDF."
            },
            {
              tipo: "pedido",
              trecho: "Pagamento hoje",
              explicacao: "Pagamento fora do fluxo, pedido por e-mail."
            },
            {
              tipo: "urgencia",
              trecho: "Após as 15h, multa de 10%",
              explicacao: "Urgência para você pagar antes de conferir."
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 02 · Este e-mail é golpe?",
    visual: {
      componente: "caixa-email",
      conta: "marcos@daten.com.br",
      modo: "explorar",
      abrir: "alerta",
      emails: [
        {
          id: "alerta",
          nome: "Microsoft 365",
          endereco: "no-reply@microsoft365-alertas.com",
          assunto: "Atividade incomum na sua conta",
          hora: "07:12",
          externo: true,
          legitimo: false,
          corpo: [
            "Detectamos um acesso de um dispositivo desconhecido em outro país. Se não foi você, proteja sua conta em até 24 horas.",
            "{{proteger}}"
          ],
          links: [
            {
              id: "proteger",
              texto: "Proteger minha conta",
              destino: "https://account.microsoft.com.seguranca-conta.net/verify",
              botao: true,
              marca: "Microsoft"
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Phishing 03 · Reportar, não apagar",
    visual: {
      componente: "fluxo",
      titulo: "A mesma isca chegou a 40 pessoas",
      rotulo: "Reportou como anexo",
      nos: [
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          x: 10,
          y: 20
        },
        {
          id: "pagina",
          tipo: "site",
          rotulo: "Página falsa",
          detalhe: "daten-ti.com",
          x: 10,
          y: 80
        },
        {
          id: "caixas",
          tipo: "email",
          rotulo: "Caixas da Daten",
          detalhe: "40 destinatários",
          x: 40,
          y: 20
        },
        {
          id: "voce",
          tipo: "pessoa",
          rotulo: "Você",
          x: 40,
          y: 72
        },
        {
          id: "ti",
          tipo: "suporte",
          rotulo: "Segurança da TI",
          x: 72,
          y: 20
        },
        {
          id: "bruno",
          tipo: "pessoa",
          rotulo: "Bruno",
          detalhe: "já clicou",
          x: 90,
          y: 55
        },
        {
          id: "colegas",
          tipo: "pessoa",
          rotulo: "38 colegas",
          detalhe: "ainda não abriram",
          x: 72,
          y: 85
        }
      ],
      passos: [
        {
          texto: "O golpista manda a mesma isca para 40 caixas da Daten, inclusive a sua.",
          destaque: "caixas",
          mensagens: [
            {
              de: "golpista",
              para: "caixas",
              rotulo: "40 e-mails iguais",
              icone: "email",
              tom: "risco"
            },
            {
              de: "caixas",
              para: "voce",
              rotulo: "isca",
              icone: "email",
              tom: "aviso"
            }
          ]
        },
        {
          texto: "Você desconfia e encaminha a mensagem como anexo. Os cabeçalhos mostram de onde ela veio de verdade.",
          destaque: "ti",
          mensagens: [
            {
              de: "voce",
              para: "ti",
              rotulo: "e-mail como anexo",
              icone: "email",
              tom: "ok"
            }
          ]
        },
        {
          texto: "A TI bloqueia o domínio do remetente e do link. Ninguém mais chega à página falsa.",
          destaque: "pagina",
          estados: {
            pagina: "bloqueado"
          },
          mensagens: [
            {
              de: "ti",
              para: "pagina",
              rotulo: "domínio bloqueado",
              icone: "bloqueio",
              tom: "ok"
            }
          ]
        },
        {
          texto: "A TI procura a mesma mensagem nas outras caixas e a retira. Quem ainda não abriu fica protegido.",
          destaque: "colegas",
          estados: {
            colegas: "protegido",
            caixas: "protegido"
          },
          mensagens: [
            {
              de: "ti",
              para: "caixas",
              rotulo: "retirar das 40 caixas",
              icone: "bloqueio",
              tom: "ok"
            }
          ]
        },
        {
          texto: "A TI confere quem clicou. O Bruno é atendido antes do estrago.",
          destaque: "bruno",
          estados: {
            bruno: "protegido"
          },
          mensagens: [
            {
              de: "ti",
              para: "bruno",
              rotulo: "troca de senha agora",
              icone: "ok",
              tom: "ok"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Apagou na hora",
          passos: [
            {
              texto: "O golpista manda a mesma isca para 40 caixas da Daten, inclusive a sua.",
              destaque: "caixas",
              mensagens: [
                {
                  de: "golpista",
                  para: "caixas",
                  rotulo: "40 e-mails iguais",
                  icone: "email",
                  tom: "risco"
                },
                {
                  de: "caixas",
                  para: "voce",
                  rotulo: "isca",
                  icone: "email",
                  tom: "aviso"
                }
              ]
            },
            {
              texto: "Você apaga a mensagem \"para não correr risco\". A prova some e a TI nem fica sabendo.",
              destaque: "voce",
              cortes: [
                "voce>ti"
              ],
              detalhes: {
                voce: "apagou"
              }
            },
            {
              texto: "O Bruno, que já tinha clicado, digita a senha na página falsa. Ninguém percebe.",
              destaque: "bruno",
              estados: {
                bruno: "comprometido",
                pagina: "ativo"
              },
              mensagens: [
                {
                  de: "bruno",
                  para: "pagina",
                  rotulo: "senha",
                  icone: "senha",
                  tom: "risco"
                },
                {
                  de: "pagina",
                  para: "golpista",
                  rotulo: "senha do Bruno",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Os outros 38 continuam com a isca na caixa, um clique longe do golpe.",
              destaque: "colegas",
              estados: {
                colegas: "alerta"
              }
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "conversa-celular: Phishing 03 · Confirmar pelo canal certo",
    visual: {
      componente: "conversa-celular",
      app: "ligacao",
      titulo: "Para quem você liga?",
      contato: {
        nome: "Confirmar a troca de banco",
        numero: "Escolha o número"
      },
      pergunta: "Como você confirma?",
      mensagens: [
        {
          de: "sistema",
          texto: "E-mail do fornecedor Embalagens Sul: \"Mudamos de banco. Atualize a conta antes do pagamento de sexta. Para confirmar, ligue para o nosso novo número, (11) 3000-4000.\""
        },
        {
          de: "sistema",
          texto: "Antes de mudar o cadastro, você decide confirmar.",
          escolhas: [
            {
              texto: "Ligar para (11) 3000-4000, o número do e-mail",
              vai: "numero-email",
              acao: true
            },
            {
              texto: "Responder ao e-mail perguntando se é verdade",
              vai: "responder",
              acao: true
            },
            {
              texto: "Ligar para o telefone do cadastro de fornecedores",
              vai: "cadastro",
              acao: true
            }
          ]
        },
        {
          id: "numero-email",
          de: "sistema",
          texto: "Chamando (11) 3000-4000, o número que veio no e-mail..."
        },
        {
          de: "eles",
          texto: "Embalagens Sul, bom dia! Sim, mudamos de banco. Pode atualizar, a conta nova está no e-mail.",
          sinal: "Quem atende é quem mandou o e-mail. Se o e-mail é falso, o telefone também é.",
          rotuloSinal: "Número da mensagem"
        },
        {
          de: "sistema",
          texto: "Chamada encerrada",
          fim: {
            tom: "risco",
            titulo: "Você perguntou ao golpista se ele é o golpista",
            texto: "O número veio na mensagem suspeita. Tudo o que está dentro dela, o golpista controla."
          }
        },
        {
          id: "responder",
          de: "voce",
          texto: "Olá, a troca de banco é verdade mesmo?"
        },
        {
          de: "eles",
          texto: "Sim, Marcos! Pode atualizar com tranquilidade. Att, Financeiro Embalagens Sul",
          sinal: "A resposta chega de quem mandou o e-mail suspeito.",
          rotuloSinal: "Mesma origem",
          fim: {
            tom: "risco",
            titulo: "A confirmação veio do golpista",
            texto: "Responder o e-mail suspeito é conversar com quem o mandou. Ele vai confirmar tudo, com a maior gentileza."
          }
        },
        {
          id: "cadastro",
          de: "sistema",
          texto: "Chamando (11) 2187-5500, do cadastro de fornecedores da Daten..."
        },
        {
          de: "eles",
          texto: "Embalagens Sul, financeiro, bom dia."
        },
        {
          de: "voce",
          texto: "Oi, aqui é o Marcos, da Daten. Vocês mudaram de banco?"
        },
        {
          de: "eles",
          texto: "Não! Não mandamos e-mail nenhum. Obrigada por ligar antes.",
          fim: {
            tom: "ok",
            titulo: "Golpe desmontado",
            texto: "O telefone do cadastro existia antes da mensagem. É o único que o golpista não controla."
          }
        }
      ]
    },
  },
  {
    titulo: "fluxo: Phishing 03 · Cliquei. E agora?",
    visual: {
      componente: "fluxo",
      titulo: "Cada situação, um estrago a cortar",
      rotulo: "Abri um anexo",
      nos: [
        {
          id: "voce",
          tipo: "pessoa",
          rotulo: "Você",
          x: 12,
          y: 72
        },
        {
          id: "notebook",
          tipo: "notebook",
          rotulo: "Seu notebook",
          x: 40,
          y: 45
        },
        {
          id: "ti",
          tipo: "suporte",
          rotulo: "TI Daten",
          x: 12,
          y: 18
        },
        {
          id: "conta",
          tipo: "nuvem",
          rotulo: "Sua conta",
          detalhe: "Microsoft 365",
          x: 88,
          y: 18
        },
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          x: 62,
          y: 85
        },
        {
          id: "banco",
          tipo: "banco",
          rotulo: "Banco",
          x: 88,
          y: 72
        }
      ],
      passos: [
        {
          texto: "Você abre o anexo e um programa do golpista se instala no notebook.",
          destaque: "notebook",
          estados: {
            notebook: "comprometido"
          },
          mensagens: [
            {
              de: "voce",
              para: "notebook",
              rotulo: "anexo aberto",
              icone: "arquivo",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Pela rede, o programa recebe ordens do golpista e manda seus arquivos.",
          destaque: "golpista",
          mensagens: [
            {
              de: "golpista",
              para: "notebook",
              rotulo: "comandos",
              icone: "comando",
              tom: "risco"
            },
            {
              de: "notebook",
              para: "golpista",
              rotulo: "arquivos",
              icone: "dados",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Tire o cabo e desligue o Wi-Fi, sem desligar o notebook. Sem rede, o programa não fala com o golpista nem se espalha.",
          destaque: "notebook",
          estados: {
            notebook: "alerta"
          },
          detalhes: {
            notebook: "fora da rede"
          },
          cortes: [
            "golpista>notebook"
          ]
        },
        {
          texto: "Ligue para a TI. Ligado, o notebook guarda as pistas do que aconteceu.",
          destaque: "ti",
          estados: {
            ti: "ativo"
          },
          mensagens: [
            {
              de: "voce",
              para: "ti",
              rotulo: "ligação",
              icone: "ligacao",
              tom: "ok"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Só cliquei",
          passos: [
            {
              texto: "Você clica no link e a página falsa abre. Não digita nada.",
              destaque: "notebook",
              estados: {
                notebook: "alerta"
              },
              detalhes: {
                notebook: "página falsa aberta"
              },
              mensagens: [
                {
                  de: "voce",
                  para: "notebook",
                  rotulo: "clique",
                  icone: "link",
                  tom: "aviso"
                }
              ]
            },
            {
              texto: "Feche a página e avise a TI. Ela bloqueia o domínio para todos e confere se algo foi baixado.",
              destaque: "ti",
              estados: {
                notebook: "protegido"
              },
              mensagens: [
                {
                  de: "voce",
                  para: "ti",
                  rotulo: "aviso",
                  icone: "email",
                  tom: "ok"
                }
              ]
            }
          ]
        },
        {
          rotulo: "Digitei a senha",
          passos: [
            {
              texto: "A senha digitada na página falsa vai para o golpista.",
              destaque: "golpista",
              mensagens: [
                {
                  de: "voce",
                  para: "golpista",
                  rotulo: "sua senha",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Ele entra na sua conta com ela.",
              destaque: "conta",
              estados: {
                conta: "comprometido"
              },
              mensagens: [
                {
                  de: "golpista",
                  para: "conta",
                  rotulo: "login",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Troque a senha pelo endereço oficial, digitado por você. A senha que o golpista tem para de funcionar.",
              destaque: "conta",
              estados: {
                conta: "protegido"
              },
              cortes: [
                "golpista>conta"
              ],
              mensagens: [
                {
                  de: "voce",
                  para: "conta",
                  rotulo: "senha nova",
                  icone: "senha",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "Avise a TI. Ela derruba as sessões que o golpista já tinha aberto.",
              destaque: "ti",
              mensagens: [
                {
                  de: "voce",
                  para: "ti",
                  rotulo: "aviso",
                  icone: "ligacao",
                  tom: "ok"
                }
              ]
            }
          ]
        },
        {
          rotulo: "Passei um código",
          passos: [
            {
              texto: "Você lê o código de verificação para quem ligou.",
              destaque: "golpista",
              mensagens: [
                {
                  de: "voce",
                  para: "golpista",
                  rotulo: "código",
                  icone: "codigo",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Com o código, alguém está entrando na sua conta agora.",
              destaque: "conta",
              estados: {
                conta: "comprometido"
              },
              mensagens: [
                {
                  de: "golpista",
                  para: "conta",
                  rotulo: "entrando agora",
                  icone: "codigo",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Avise a TI imediatamente. Ela derruba a sessão e bloqueia a conta até você trocar a senha.",
              destaque: "ti",
              estados: {
                conta: "protegido"
              },
              cortes: [
                "golpista>conta"
              ],
              mensagens: [
                {
                  de: "voce",
                  para: "ti",
                  rotulo: "aviso já",
                  icone: "ligacao",
                  tom: "ok"
                },
                {
                  de: "ti",
                  para: "conta",
                  rotulo: "sessão derrubada",
                  icone: "bloqueio",
                  tom: "ok"
                }
              ]
            }
          ]
        },
        {
          rotulo: "Paguei",
          passos: [
            {
              texto: "O boleto ou o Pix manda o dinheiro para a conta do golpista.",
              destaque: "banco",
              mensagens: [
                {
                  de: "voce",
                  para: "banco",
                  rotulo: "pagamento",
                  icone: "dinheiro",
                  tom: "risco"
                },
                {
                  de: "banco",
                  para: "golpista",
                  rotulo: "dinheiro",
                  icone: "dinheiro",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Avise o gestor, a TI e o banco na hora: há prazo para tentar bloquear o valor.",
              destaque: "banco",
              estados: {
                banco: "alerta"
              },
              detalhes: {
                banco: "tentando bloquear"
              },
              mensagens: [
                {
                  de: "voce",
                  para: "banco",
                  rotulo: "pedido de bloqueio",
                  icone: "alerta",
                  tom: "aviso"
                },
                {
                  de: "voce",
                  para: "ti",
                  rotulo: "aviso",
                  icone: "ligacao",
                  tom: "ok"
                }
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Phishing 03 · Na Daten",
    visual: {
      componente: "fluxo",
      titulo: "A sexta-feira em que a senha foi digitada",
      rotulo: "Ficou calado",
      nos: [
        {
          id: "bruno",
          tipo: "pessoa",
          rotulo: "Bruno",
          detalhe: "compras",
          x: 12,
          y: 50
        },
        {
          id: "pagina",
          tipo: "site",
          rotulo: "Falso Microsoft 365",
          x: 40,
          y: 15
        },
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          x: 40,
          y: 85
        },
        {
          id: "email",
          tipo: "email",
          rotulo: "E-mail do Bruno",
          detalhe: "endereço verdadeiro",
          x: 66,
          y: 50
        },
        {
          id: "fornecedores",
          tipo: "empresa",
          rotulo: "Fornecedores e assistências",
          x: 90,
          y: 20
        },
        {
          id: "ti",
          tipo: "suporte",
          rotulo: "TI Daten",
          x: 90,
          y: 82
        }
      ],
      passos: [
        {
          texto: "Sexta, 17h50. O Bruno digita a senha numa página falsa do Microsoft 365.",
          destaque: "pagina",
          mensagens: [
            {
              de: "bruno",
              para: "pagina",
              rotulo: "senha",
              icone: "senha",
              tom: "risco"
            },
            {
              de: "pagina",
              para: "golpista",
              rotulo: "senha do Bruno",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Ele percebe na hora, fica com vergonha e vai embora sem avisar ninguém.",
          destaque: "bruno",
          cortes: [
            "bruno>ti"
          ],
          detalhes: {
            bruno: "em silêncio"
          }
        },
        {
          texto: "No fim de semana, o golpista entra no e-mail do Bruno.",
          destaque: "email",
          estados: {
            email: "comprometido"
          },
          mensagens: [
            {
              de: "golpista",
              para: "email",
              rotulo: "login",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Do endereço verdadeiro do Bruno saem 300 e-mails com boletos falsos. Na segunda, dois fornecedores tinham pago.",
          destaque: "fornecedores",
          estados: {
            fornecedores: "comprometido"
          },
          detalhes: {
            fornecedores: "2 pagaram"
          },
          mensagens: [
            {
              de: "email",
              para: "fornecedores",
              rotulo: "300 boletos falsos",
              icone: "dinheiro",
              tom: "risco"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Avisou às 17h51",
          passos: [
            {
              texto: "Sexta, 17h50. O Bruno digita a senha numa página falsa do Microsoft 365.",
              destaque: "pagina",
              mensagens: [
                {
                  de: "bruno",
                  para: "pagina",
                  rotulo: "senha",
                  icone: "senha",
                  tom: "risco"
                },
                {
                  de: "pagina",
                  para: "golpista",
                  rotulo: "senha do Bruno",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Às 17h51 ele troca a senha pelo endereço oficial e liga para a TI.",
              destaque: "ti",
              mensagens: [
                {
                  de: "bruno",
                  para: "email",
                  rotulo: "senha nova",
                  icone: "senha",
                  tom: "ok"
                },
                {
                  de: "bruno",
                  para: "ti",
                  rotulo: "ligação",
                  icone: "ligacao",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "A TI derruba em minutos qualquer sessão do golpista. A senha roubada não abre mais nada.",
              destaque: "email",
              estados: {
                email: "protegido",
                golpista: "bloqueado"
              },
              cortes: [
                "golpista>email"
              ],
              mensagens: [
                {
                  de: "ti",
                  para: "email",
                  rotulo: "sessões derrubadas",
                  icone: "bloqueio",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "Nenhum boleto falso sai. Os fornecedores nem ficam sabendo.",
              destaque: "fornecedores",
              estados: {
                fornecedores: "protegido"
              }
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Phishing 03 · Um bom aviso para a TI",
    visual: {
      componente: "caixa-email",
      titulo: "Reporte o boleto com um bom aviso",
      conta: "marcos@daten.com.br",
      modo: "explorar",
      abrir: "boleto",
      emails: [
        {
          id: "boleto",
          nome: "Assistência Técnica Norte",
          endereco: "cobranca@daten-assistencias.com",
          assunto: "Boleto reparos novembro",
          hora: "10:12",
          externo: true,
          legitimo: false,
          corpo: [
            "Prezados, segue o boleto dos reparos de novembro. Pagamento hoje; após as 15h, multa de 10%.",
            "{{via}}"
          ],
          links: [
            {
              id: "via",
              texto: "Emitir 2ª via",
              destino: "https://boletos.daten.com.br.pagamento-rapido.net/2291",
              botao: true,
              marca: "Boletos Daten"
            }
          ],
          acoes: [
            {
              rotulo: "Reportar phishing",
              cena: "reporte",
              tom: "ok",
              titulo: "Um aviso que acelera tudo",
              texto: "As cinco informações deixam a TI agir sem precisar perguntar. E a mensagem vai como anexo, com os cabeçalhos.",
              aviso: [
                "O que chegou: e-mail \"Boleto reparos novembro\", de cobranca@daten-assistencias.com",
                "Quando: hoje, 10h12",
                "O que eu fiz: cliquei no link \"2ª via\"",
                "Digitei algo? Sim, e-mail e senha, às 10h14",
                "O que já fiz depois: troquei a senha às 10h20"
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "conversa-celular: Phishing 04 · O golpe saiu do e-mail",
    visual: {
      componente: "conversa-celular",
      app: "sms",
      titulo: "Um SMS do \"banco\"",
      contato: {
        nome: "29012",
        numero: "Código curto",
        sinal: "Qualquer um manda SMS para qualquer número, em massa, até com o nome do banco no remetente."
      },
      mensagens: [
        {
          de: "eles",
          texto: "Banco: compra de R$ 2.890 não reconhecida? Bloqueie agora em",
          hora: "08:14",
          link: {
            texto: "bit.ly/bco-seg",
            destino: "https://bco-seguranca.top/login"
          },
          sinal: "O link é encurtado e leva a bco-seguranca.top, que não é o banco. No celular, não dá para parar o mouse em cima.",
          rotuloSinal: "Link encurtado",
          escolhas: [
            {
              texto: "Tocar no link para bloquear a compra",
              vai: "link",
              acao: true
            },
            {
              texto: "Abrir o aplicativo do banco por conta própria",
              vai: "app",
              acao: true
            },
            {
              texto: "Responder \"NÃO RECONHEÇO\"",
              vai: "responder"
            }
          ]
        },
        {
          id: "link",
          de: "sistema",
          texto: "Abre bco-seguranca.top: uma página igual à do banco pede agência, conta e senha.",
          fim: {
            tom: "risco",
            titulo: "A página é do golpista",
            texto: "O que você digitar ali vai para ele. O link veio na própria mensagem, que é a isca."
          }
        },
        {
          id: "app",
          de: "sistema",
          texto: "No app do banco, aberto por você: nenhuma compra de R$ 2.890. Tudo normal.",
          fim: {
            tom: "ok",
            titulo: "Conferido sem tocar na isca",
            texto: "Abrir o aplicativo ou o site por conta própria é o caminho seguro para qualquer SMS."
          }
        },
        {
          id: "responder",
          de: "voce",
          texto: "NÃO RECONHEÇO"
        },
        {
          de: "eles",
          texto: "Para cancelar, ligue para a central de segurança: 0800 591 4410.",
          sinal: "O telefone também veio da mensagem. Quem atende é o golpista, ao vivo.",
          rotuloSinal: "Número da mensagem",
          fim: {
            tom: "aviso",
            titulo: "Você confirmou que o número está ativo",
            texto: "Responder só alimenta a conversa e leva a um telefone controlado pelo golpista. Abra o app do banco por conta própria."
          }
        }
      ]
    },
  },
  {
    titulo: "conversa-celular: Phishing 04 · O golpe do número novo",
    visual: {
      componente: "conversa-celular",
      app: "whatsapp",
      titulo: "\"Troquei de número, salva aí\"",
      contato: {
        nome: "Renata Lima",
        numero: "+55 11 97342-1180",
        desconhecido: true,
        sinal: "Número fora da agenda. A foto e o nome da Renata foram copiados do WhatsApp e do LinkedIn dela."
      },
      mensagens: [
        {
          de: "eles",
          texto: "Oi, aqui é a Renata, esse é meu número novo. Salva aí!",
          hora: "15:02",
          sinal: "Cria a identidade falsa. Foto e nome quem escolhe é quem criou a conta.",
          rotuloSinal: "Identidade"
        },
        {
          de: "eles",
          texto: "Tô numa reunião com cliente, não posso falar.",
          hora: "15:02",
          sinal: "Impede a ligação que desmascararia o golpe.",
          rotuloSinal: "Sem ligação"
        },
        {
          de: "eles",
          texto: "Preciso pagar um fornecedor agora. Faz um Pix de R$ 3.900 que te devolvo amanhã?",
          hora: "15:03",
          sinal: "O pedido de dinheiro, com pressa.",
          rotuloSinal: "Pedido"
        },
        {
          de: "eles",
          texto: "Não comenta com ninguém, é surpresa da diretoria.",
          hora: "15:03",
          sinal: "Isola você de quem poderia conferir.",
          rotuloSinal: "Segredo",
          escolhas: [
            {
              texto: "Fazer o Pix",
              vai: "pix"
            },
            {
              texto: "Pedir para ligar rapidinho",
              vai: "pedir",
              diz: "Posso te ligar rapidinho?"
            },
            {
              texto: "Ligar para o número antigo da Renata",
              vai: "antigo",
              acao: true
            }
          ]
        },
        {
          id: "pix",
          de: "voce",
          texto: "Feito! Mandei o comprovante."
        },
        {
          de: "sistema",
          texto: "Pix de R$ 3.900,00 enviado",
          fim: {
            tom: "risco",
            titulo: "O dinheiro foi para o golpista",
            texto: "Pix não tem volta. A Renata de verdade nem sabe dessa conversa."
          }
        },
        {
          id: "pedir",
          de: "eles",
          texto: "Não dá, tô no meio da reunião! É rapidinho, por favor, o fornecedor tá esperando.",
          sinal: "Insiste em não falar por voz. Quem é de verdade não se importa de ser conferido.",
          rotuloSinal: "Fuga da ligação",
          escolhas: [
            {
              texto: "Fazer o Pix",
              vai: "pix"
            },
            {
              texto: "Ligar para o número antigo da Renata",
              vai: "antigo",
              acao: true
            }
          ]
        },
        {
          id: "antigo",
          de: "sistema",
          texto: "Você liga para a Renata pelo número salvo na agenda."
        },
        {
          de: "sistema",
          texto: "Na ligação, a Renata: \"Oi! Não troquei de número, não. Tô aqui na minha mesa. Que golpe!\"",
          fim: {
            tom: "ok",
            titulo: "Golpe desmontado",
            texto: "Denuncie o número no WhatsApp e avise a Renata e a TI: os contatos dela devem estar recebendo a mesma mensagem."
          }
        }
      ]
    },
  },
  {
    titulo: "conversa-celular: Phishing 04 · O falso suporte de TI",
    visual: {
      componente: "conversa-celular",
      app: "ligacao",
      titulo: "O \"suporte\" ligou",
      contato: {
        nome: "Rafael, suporte de TI",
        numero: "Ramal 4410 · TI Daten",
        sinal: "O número na tela é só um texto que a central de quem liga escolhe. Dá para falsificar até o ramal da TI."
      },
      mensagens: [
        {
          de: "eles",
          texto: "Oi, é o Rafael, do suporte. Seu notebook está mandando alertas de vírus para o nosso painel.",
          sinal: "Medo e autoridade, ao vivo.",
          rotuloSinal: "Pressão"
        },
        {
          de: "eles",
          texto: "Para eu limpar daqui, instale o programa de acesso remoto do link que mandei no seu Teams.",
          sinal: "Quem instala acesso remoto entrega o controle do computador a quem está do outro lado.",
          rotuloSinal: "Acesso remoto",
          escolhas: [
            {
              texto: "Instalar o programa",
              vai: "instalar",
              acao: true
            },
            {
              texto: "Pedir nome completo e matrícula",
              vai: "matricula",
              diz: "Qual o seu nome completo e a sua matrícula?"
            },
            {
              texto: "Dizer que vai retornar e desligar",
              vai: "retornar",
              diz: "Vou te retornar pelo ramal da TI, tá?"
            }
          ]
        },
        {
          id: "instalar",
          de: "sistema",
          texto: "Programa instalado. O cursor começa a se mexer sozinho.",
          fim: {
            tom: "risco",
            titulo: "O golpista controla o seu notebook",
            texto: "Arquivos, e-mail, sistemas: tudo o que você acessa, ele acessa. Tire o notebook da rede e ligue para a TI pelo ramal da agenda."
          }
        },
        {
          id: "matricula",
          de: "eles",
          texto: "Rafael Souza, matrícula 20417. Pode conferir no portal. Agora instala, por favor, que o vírus está se espalhando.",
          sinal: "Nome e matrícula de alguém real são fáceis de descobrir. Não provam quem está ligando.",
          rotuloSinal: "Dados públicos",
          escolhas: [
            {
              texto: "Instalar o programa",
              vai: "instalar",
              acao: true
            },
            {
              texto: "Dizer que vai retornar e desligar",
              vai: "retornar",
              diz: "Vou te retornar pelo ramal da TI, tá?"
            }
          ]
        },
        {
          id: "retornar",
          de: "eles",
          texto: "Não precisa, é urgente! Se desligar, perco o chamado...",
          sinal: "Quem é da TI de verdade não se importa de você ligar de volta.",
          rotuloSinal: "Fuga"
        },
        {
          de: "sistema",
          texto: "Você desliga e liga para o ramal da TI que está na agenda interna."
        },
        {
          de: "sistema",
          texto: "No ramal da agenda, a TI: \"Não ligamos para você, e não há alerta nenhum do seu notebook. Obrigado por avisar!\"",
          fim: {
            tom: "ok",
            titulo: "Golpe desmontado",
            texto: "Quem liga não escolhe o canal. Você escolhe, pelo ramal que já conhecia."
          }
        }
      ]
    },
  },
  {
    titulo: "conversa-celular: Phishing 04 · Na Daten",
    visual: {
      componente: "conversa-celular",
      app: "teams",
      titulo: "A \"TI\" pedindo a senha no Teams",
      contato: {
        nome: "Suporte TI Daten",
        externo: true,
        sinal: "O selo Externo diz que a conta foi criada fora da Daten. Qualquer um cria uma conta com esse nome."
      },
      mensagens: [
        {
          de: "eles",
          texto: "Olá! Vamos migrar sua caixa de e-mail hoje às 14h.",
          hora: "10:31"
        },
        {
          de: "eles",
          texto: "Para não perder e-mails, responda com sua senha atual.",
          hora: "10:31",
          sinal: "A TI da Daten nunca pede senha, por nenhum canal.",
          rotuloSinal: "Pedido de senha",
          escolhas: [
            {
              texto: "Responder com a senha",
              vai: "senha",
              diz: "Minha senha é ••••••••"
            },
            {
              texto: "Abrir chamado no service desk perguntando",
              vai: "chamado",
              acao: true
            },
            {
              texto: "Só ignorar a mensagem",
              vai: "ignorar",
              acao: true
            }
          ]
        },
        {
          id: "senha",
          de: "eles",
          texto: "Obrigado! Migração agendada.",
          fim: {
            tom: "risco",
            titulo: "A senha foi para fora da Daten",
            texto: "Foi o que aconteceu com três técnicos. A conta era externa, e o Teams avisava."
          }
        },
        {
          id: "chamado",
          de: "sistema",
          texto: "Chamado aberto: \"Recebi no Teams um pedido de senha para migração. É da TI?\""
        },
        {
          de: "sistema",
          texto: "Resposta da TI: não há migração. A conta é externa e foi bloqueada; quem respondeu teve a senha trocada a tempo.",
          fim: {
            tom: "ok",
            titulo: "Foi assim que a TI descobriu",
            texto: "Um chamado bastou para proteger o laboratório inteiro."
          }
        },
        {
          id: "ignorar",
          de: "sistema",
          texto: "Você não respondeu. A mensagem continua chegando aos colegas.",
          fim: {
            tom: "aviso",
            titulo: "Você se protegeu, os colegas não",
            texto: "Sem aviso, a TI não sabe do golpe. Reporte mesmo sem ter caído."
          }
        }
      ]
    },
  },
  {
    titulo: "fluxo: Phishing 04 · A conta bancária trocada",
    visual: {
      componente: "fluxo",
      titulo: "Do endereço verdadeiro do fornecedor",
      rotulo: "Pagou na conta nova",
      nos: [
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          x: 10,
          y: 82
        },
        {
          id: "caixa",
          tipo: "email",
          rotulo: "E-mail do fornecedor",
          detalhe: "endereço verdadeiro",
          x: 10,
          y: 22
        },
        {
          id: "marcos",
          tipo: "pessoa",
          rotulo: "Marcos",
          detalhe: "contas a pagar",
          x: 45,
          y: 50
        },
        {
          id: "lara",
          tipo: "pessoa",
          rotulo: "Lara",
          detalhe: "segunda aprovação",
          x: 45,
          y: 88
        },
        {
          id: "fornecedor",
          tipo: "empresa",
          rotulo: "Fornecedor",
          detalhe: "telefone do cadastro",
          x: 88,
          y: 22
        },
        {
          id: "banco",
          tipo: "banco",
          rotulo: "Banco",
          x: 88,
          y: 80
        }
      ],
      passos: [
        {
          texto: "Dia 1: o golpista invade o e-mail do fornecedor e lê as faturas em aberto.",
          destaque: "caixa",
          estados: {
            caixa: "comprometido"
          },
          mensagens: [
            {
              de: "golpista",
              para: "caixa",
              rotulo: "invasão",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Dia 15: do endereço verdadeiro, sai \"nossa conta mudou\" com PDF timbrado. Um WhatsApp \"do financeiro\" reforça.",
          destaque: "marcos",
          mensagens: [
            {
              de: "caixa",
              para: "marcos",
              rotulo: "conta nova + PDF",
              icone: "email",
              tom: "aviso"
            },
            {
              de: "golpista",
              para: "marcos",
              rotulo: "WhatsApp reforçando",
              icone: "ligacao",
              tom: "aviso"
            }
          ]
        },
        {
          texto: "Dia 16: o pagamento vai para a conta do golpista.",
          destaque: "banco",
          estados: {
            marcos: "comprometido"
          },
          mensagens: [
            {
              de: "marcos",
              para: "banco",
              rotulo: "pagamento",
              icone: "dinheiro",
              tom: "risco"
            },
            {
              de: "banco",
              para: "golpista",
              rotulo: "dinheiro",
              icone: "dinheiro",
              tom: "risco"
            }
          ]
        },
        {
          texto: "O fornecedor real nunca recebeu e cobra depois. O remetente certo não bastou.",
          destaque: "fornecedor",
          estados: {
            fornecedor: "alerta"
          },
          detalhes: {
            fornecedor: "cobra a fatura"
          }
        }
      ],
      alternativas: [
        {
          rotulo: "Cadastro + segunda pessoa",
          passos: [
            {
              texto: "Dia 1: o golpista invade o e-mail do fornecedor e lê as faturas em aberto.",
              destaque: "caixa",
              estados: {
                caixa: "comprometido"
              },
              mensagens: [
                {
                  de: "golpista",
                  para: "caixa",
                  rotulo: "invasão",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Dia 15: do endereço verdadeiro, sai \"nossa conta mudou\" com PDF timbrado.",
              destaque: "marcos",
              mensagens: [
                {
                  de: "caixa",
                  para: "marcos",
                  rotulo: "conta nova + PDF",
                  icone: "email",
                  tom: "aviso"
                }
              ]
            },
            {
              texto: "O Marcos segura o pagamento e liga para o telefone do cadastro. \"Não mudamos de conta.\"",
              destaque: "fornecedor",
              mensagens: [
                {
                  de: "marcos",
                  para: "fornecedor",
                  rotulo: "telefone do cadastro",
                  icone: "ligacao",
                  tom: "ok"
                },
                {
                  de: "fornecedor",
                  para: "marcos",
                  rotulo: "não mudamos",
                  icone: "ok",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "A Lara, segunda aprovação, recusa a troca. O fornecedor descobre que a caixa dele foi invadida.",
              destaque: "lara",
              estados: {
                marcos: "protegido",
                lara: "protegido",
                golpista: "bloqueado"
              },
              cortes: [
                "marcos>banco"
              ],
              mensagens: [
                {
                  de: "marcos",
                  para: "lara",
                  rotulo: "troca recusada",
                  icone: "bloqueio",
                  tom: "ok"
                }
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Senhas 01 · Como uma senha cai",
    visual: {
      componente: "fluxo",
      titulo: "Três caminhos até a sua senha",
      rotulo: "Phishing",
      nos: [
        {
          id: "voce",
          tipo: "pessoa",
          rotulo: "Você",
          x: 10,
          y: 50
        },
        {
          id: "pagina",
          tipo: "site",
          rotulo: "Página falsa",
          x: 38,
          y: 15
        },
        {
          id: "programa",
          tipo: "servidor",
          rotulo: "Programa que adivinha",
          detalhe: "bilhões de tentativas",
          x: 38,
          y: 50
        },
        {
          id: "loja",
          tipo: "site",
          rotulo: "Loja invadida",
          detalhe: "onde você tem cadastro",
          x: 38,
          y: 85
        },
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          x: 66,
          y: 50
        },
        {
          id: "conta",
          tipo: "nuvem",
          rotulo: "Sua conta",
          detalhe: "e-mail da Daten",
          x: 90,
          y: 50
        }
      ],
      passos: [
        {
          texto: "Você digita a senha numa página falsa. É o que você viu no Nível 1.",
          destaque: "pagina",
          mensagens: [
            {
              de: "voce",
              para: "pagina",
              rotulo: "sua senha",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "A página entrega a senha ao golpista, que entra na sua conta.",
          destaque: "conta",
          estados: {
            conta: "comprometido"
          },
          mensagens: [
            {
              de: "pagina",
              para: "golpista",
              rotulo: "senha",
              icone: "senha",
              tom: "risco"
            },
            {
              de: "golpista",
              para: "conta",
              rotulo: "login",
              icone: "senha",
              tom: "risco"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Adivinhação",
          passos: [
            {
              texto: "Você não clica em nada. O golpista põe um programa para testar senhas prováveis, bilhões delas.",
              destaque: "programa",
              estados: {
                programa: "ativo"
              },
              mensagens: [
                {
                  de: "golpista",
                  para: "programa",
                  rotulo: "listas e padrões",
                  icone: "comando",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Se a sua senha é previsível, o programa chega nela. Esta lição é sobre esse caminho.",
              destaque: "conta",
              estados: {
                conta: "comprometido"
              },
              mensagens: [
                {
                  de: "programa",
                  para: "golpista",
                  rotulo: "senha achada",
                  icone: "senha",
                  tom: "risco"
                },
                {
                  de: "golpista",
                  para: "conta",
                  rotulo: "login",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            }
          ]
        },
        {
          rotulo: "Vazamento",
          passos: [
            {
              texto: "Um site onde você usa a senha é invadido, e a lista de e-mails e senhas vaza.",
              destaque: "loja",
              estados: {
                loja: "comprometido"
              },
              mensagens: [
                {
                  de: "loja",
                  para: "golpista",
                  rotulo: "lista vazada",
                  icone: "dados",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "O golpista testa a mesma senha na sua conta da Daten. Tema da lição 3.",
              destaque: "conta",
              estados: {
                conta: "comprometido"
              },
              mensagens: [
                {
                  de: "golpista",
                  para: "conta",
                  rotulo: "mesma senha",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "forca-senha: Senhas 01 · O programa que adivinha",
    visual: {
      componente: "forca-senha",
      titulo: "O programa ataca na ordem do mais provável",
      inicial: "Daten2026!",
      exemplos: [
        123456,
        "Daten2026!",
        "Mudar@123",
        "Joao1985",
        "P@ssw0rd"
      ],
      empresa: [
        "daten"
      ]
    },
  },
  {
    titulo: "forca-senha: Senhas 01 · Tamanho vence complicação",
    visual: {
      componente: "forca-senha",
      titulo: "Tempo para testar todas as combinações",
      digitar: false,
      etapas: false,
      comparar: [
        {
          senha: "Xk9#mQ2!",
          rotulo: "8 caracteres sorteados"
        },
        {
          senha: "cobre-tucano-alface-vinil",
          rotulo: "4 palavras sorteadas"
        },
        {
          senha: "cobre-tucano-alface-vinil-trapo",
          rotulo: "5 palavras sorteadas"
        },
        {
          senha: "cobre-tucano-alface-vinil-trapo-harpa",
          rotulo: "6 palavras sorteadas"
        }
      ]
    },
  },
  {
    titulo: "forca-senha: Senhas 01 · A frase-senha",
    visual: {
      componente: "forca-senha",
      titulo: "Frases boas e frases que caem",
      inicial: "girafa-tijolo-samba-nublado-pires",
      exemplos: [
        "batatinha-quando-nasce",
        "eu-amo-a-daten",
        "flamengo-campeao-2019",
        "girafa-tijolo-samba-nublado-pires"
      ],
      gerador: true
    },
  },
  {
    titulo: "fluxo: Senhas 01 · Na Daten",
    visual: {
      componente: "fluxo",
      titulo: "A senha do balcão",
      rotulo: "Um login para três",
      nos: [
        {
          id: "ana",
          tipo: "pessoa",
          rotulo: "Ana",
          detalhe: "técnica",
          x: 10,
          y: 18
        },
        {
          id: "caio",
          tipo: "pessoa",
          rotulo: "Caio",
          detalhe: "técnico",
          x: 10,
          y: 50
        },
        {
          id: "davi",
          tipo: "pessoa",
          rotulo: "Davi",
          detalhe: "técnico",
          x: 10,
          y: 82
        },
        {
          id: "papel",
          tipo: "documento",
          rotulo: "Papel no monitor",
          detalhe: "Balcao@2024",
          x: 38,
          y: 82
        },
        {
          id: "sistema",
          tipo: "servidor",
          rotulo: "Sistema de ordens de serviço",
          x: 55,
          y: 40
        },
        {
          id: "registro",
          tipo: "documento",
          rotulo: "Registro",
          detalhe: "quem fez o quê",
          x: 88,
          y: 40
        }
      ],
      passos: [
        {
          texto: "Os três técnicos entram com o mesmo login, \"balcao\". A senha Balcao@2024 fica num papel colado no monitor.",
          destaque: "papel",
          estados: {
            papel: "alerta"
          },
          mensagens: [
            {
              de: "ana",
              para: "sistema",
              rotulo: "balcao",
              icone: "senha"
            },
            {
              de: "caio",
              para: "sistema",
              rotulo: "balcao",
              icone: "senha"
            },
            {
              de: "davi",
              para: "sistema",
              rotulo: "balcao",
              icone: "senha"
            }
          ]
        },
        {
          texto: "Uma ordem de serviço é encerrada por engano, e um notebook sai sem conserto.",
          destaque: "sistema",
          estados: {
            sistema: "comprometido"
          },
          detalhes: {
            sistema: "OS encerrada por engano"
          },
          mensagens: [
            {
              de: "caio",
              para: "sistema",
              rotulo: "encerrar OS",
              icone: "comando",
              tom: "risco"
            }
          ]
        },
        {
          texto: "O registro só diz \"balcao\". Ninguém consegue saber quem fez aquilo.",
          destaque: "registro",
          estados: {
            registro: "alerta"
          },
          detalhes: {
            registro: "quem? balcao"
          },
          mensagens: [
            {
              de: "sistema",
              para: "registro",
              rotulo: "feito por balcao",
              icone: "dados",
              tom: "aviso"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Um login para cada um",
          passos: [
            {
              texto: "Cada técnico ganha o próprio login, com frase-senha. O papel sai do monitor.",
              destaque: "sistema",
              estados: {
                papel: "desligado",
                ana: "protegido",
                caio: "protegido",
                davi: "protegido"
              },
              mensagens: [
                {
                  de: "ana",
                  para: "sistema",
                  rotulo: "ana.souza",
                  icone: "senha",
                  tom: "ok"
                },
                {
                  de: "caio",
                  para: "sistema",
                  rotulo: "caio.lima",
                  icone: "senha",
                  tom: "ok"
                },
                {
                  de: "davi",
                  para: "sistema",
                  rotulo: "davi.rocha",
                  icone: "senha",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "A sessão passa a bloquear sozinha após alguns minutos parada. Ninguém usa o login de quem saiu da mesa.",
              destaque: "sistema",
              detalhes: {
                sistema: "bloqueio automático"
              }
            },
            {
              texto: "Quando uma ordem é encerrada, o registro mostra quem foi e a que horas.",
              destaque: "registro",
              estados: {
                registro: "protegido"
              },
              detalhes: {
                registro: "caio.lima às 15h02"
              },
              mensagens: [
                {
                  de: "sistema",
                  para: "registro",
                  rotulo: "feito por caio.lima",
                  icone: "dados",
                  tom: "ok"
                }
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "autenticador: Senhas 02 · Uma segunda tranca",
    visual: {
      componente: "autenticador",
      cena: "vazada",
      conta: "marcos@daten.com.br",
      origem: "phishing da semana passada"
    },
  },
  {
    titulo: "fluxo: Senhas 02 · Dois fatores de tipos diferentes",
    visual: {
      componente: "fluxo",
      titulo: "Dois fatores ou duas coisas que você sabe?",
      rotulo: "Senha + app no celular",
      nos: [
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          detalhe: "tem a senha",
          x: 12,
          y: 50
        },
        {
          id: "redes",
          tipo: "site",
          rotulo: "Redes sociais do Marcos",
          x: 12,
          y: 85
        },
        {
          id: "conta",
          tipo: "nuvem",
          rotulo: "Conta do Marcos",
          x: 55,
          y: 50
        },
        {
          id: "celular",
          tipo: "celular",
          rotulo: "Celular do Marcos",
          detalhe: "no bolso dele",
          x: 88,
          y: 20
        }
      ],
      passos: [
        {
          texto: "O golpista tem a senha do Marcos e tenta entrar.",
          destaque: "conta",
          mensagens: [
            {
              de: "golpista",
              para: "conta",
              rotulo: "senha certa",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "A conta pede a segunda prova, de outro tipo. O pedido vai para o celular, que está no bolso do Marcos.",
          destaque: "celular",
          mensagens: [
            {
              de: "conta",
              para: "celular",
              rotulo: "aprovar entrada?",
              icone: "codigo",
              tom: "aviso"
            }
          ]
        },
        {
          texto: "Sem o celular na mão, o golpista para aqui. A senha sozinha não abre a conta.",
          destaque: "conta",
          estados: {
            conta: "protegido",
            golpista: "bloqueado"
          },
          cortes: [
            "golpista>celular"
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Senha + pergunta secreta",
          passos: [
            {
              texto: "O golpista tem a senha do Marcos e tenta entrar.",
              destaque: "conta",
              mensagens: [
                {
                  de: "golpista",
                  para: "conta",
                  rotulo: "senha certa",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "A conta pergunta: \"nome do primeiro pet\". É outra coisa que se sabe, não que se tem.",
              destaque: "conta",
              mensagens: [
                {
                  de: "conta",
                  para: "golpista",
                  rotulo: "nome do primeiro pet?",
                  icone: "alerta",
                  tom: "aviso"
                }
              ]
            },
            {
              texto: "O golpista acha a resposta numa foto antiga nas redes sociais.",
              destaque: "redes",
              mensagens: [
                {
                  de: "redes",
                  para: "golpista",
                  rotulo: "\"saudade do Thor\"",
                  icone: "busca",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Duas coisas que se sabe, duas roubadas. A conta abre.",
              destaque: "conta",
              estados: {
                conta: "comprometido"
              },
              mensagens: [
                {
                  de: "golpista",
                  para: "conta",
                  rotulo: "Thor",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "autenticador: Senhas 02 · O app autenticador",
    visual: {
      componente: "autenticador",
      cena: "codigo",
      conta: "marcos@daten.com.br"
    },
  },
  {
    titulo: "fluxo: Senhas 02 · SMS e a troca de chip",
    visual: {
      componente: "fluxo",
      titulo: "Para onde vai o código",
      rotulo: "Código por SMS",
      nos: [
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          detalhe: "tem a senha",
          x: 12,
          y: 50
        },
        {
          id: "operadora",
          tipo: "antena",
          rotulo: "Operadora",
          x: 42,
          y: 15
        },
        {
          id: "chip",
          tipo: "celular",
          rotulo: "Chip do golpista",
          x: 42,
          y: 85
        },
        {
          id: "celular",
          tipo: "celular",
          rotulo: "Celular do Marcos",
          x: 88,
          y: 15
        },
        {
          id: "conta",
          tipo: "nuvem",
          rotulo: "Conta do Marcos",
          x: 88,
          y: 70
        }
      ],
      passos: [
        {
          texto: "O golpista liga para a operadora com os dados pessoais do Marcos e pede um chip novo \"porque perdeu o celular\".",
          destaque: "operadora",
          mensagens: [
            {
              de: "golpista",
              para: "operadora",
              rotulo: "\"perdi o chip\"",
              icone: "ligacao",
              tom: "risco"
            }
          ]
        },
        {
          texto: "A operadora transfere o número para o chip do golpista. O celular do Marcos fica sem sinal.",
          destaque: "celular",
          estados: {
            celular: "desligado",
            chip: "ativo"
          },
          detalhes: {
            celular: "sem sinal"
          },
          cortes: [
            "operadora>celular"
          ],
          mensagens: [
            {
              de: "operadora",
              para: "chip",
              rotulo: "número do Marcos",
              icone: "dados",
              tom: "risco"
            }
          ]
        },
        {
          texto: "O golpista entra com a senha, e o SMS com o código chega para ele.",
          destaque: "conta",
          estados: {
            conta: "comprometido"
          },
          mensagens: [
            {
              de: "golpista",
              para: "conta",
              rotulo: "senha",
              icone: "senha",
              tom: "risco"
            },
            {
              de: "operadora",
              para: "chip",
              rotulo: "SMS com código",
              icone: "codigo",
              tom: "risco"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Código do app",
          passos: [
            {
              texto: "O golpista consegue o chip com o número do Marcos, do mesmo jeito.",
              destaque: "chip",
              estados: {
                celular: "alerta",
                chip: "ativo"
              },
              detalhes: {
                celular: "sem sinal"
              },
              mensagens: [
                {
                  de: "operadora",
                  para: "chip",
                  rotulo: "número do Marcos",
                  icone: "dados",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Ele entra com a senha. A conta pede o código do app autenticador.",
              destaque: "conta",
              mensagens: [
                {
                  de: "golpista",
                  para: "conta",
                  rotulo: "senha",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "O código é calculado dentro do celular do Marcos, não passa pela operadora. O chip novo não ajuda.",
              destaque: "celular",
              estados: {
                conta: "protegido",
                golpista: "bloqueado"
              },
              cortes: [
                "chip>conta"
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Senhas 02 · Perdi o celular. E agora?",
    visual: {
      componente: "fluxo",
      titulo: "Trocar ou perder o celular sem ficar trancado fora",
      rotulo: "Transferiu antes",
      nos: [
        {
          id: "marcos",
          tipo: "pessoa",
          rotulo: "Marcos",
          x: 10,
          y: 50
        },
        {
          id: "antigo",
          tipo: "celular",
          rotulo: "Celular antigo",
          x: 38,
          y: 18
        },
        {
          id: "novo",
          tipo: "celular",
          rotulo: "Celular novo",
          x: 38,
          y: 82
        },
        {
          id: "cofre",
          tipo: "cofre",
          rotulo: "Códigos de recuperação",
          detalhe: "gerenciador ou papel trancado",
          x: 64,
          y: 82
        },
        {
          id: "conta",
          tipo: "nuvem",
          rotulo: "Conta do Marcos",
          x: 90,
          y: 50
        },
        {
          id: "ti",
          tipo: "suporte",
          rotulo: "TI Daten",
          x: 64,
          y: 18
        }
      ],
      passos: [
        {
          texto: "Antes de apagar o celular antigo, o Marcos transfere o app autenticador para o novo.",
          destaque: "novo",
          estados: {
            novo: "ativo"
          },
          mensagens: [
            {
              de: "antigo",
              para: "novo",
              rotulo: "app transferido",
              icone: "codigo",
              tom: "ok"
            }
          ]
        },
        {
          texto: "Só depois ele apaga o antigo.",
          destaque: "antigo",
          estados: {
            antigo: "desligado"
          },
          detalhes: {
            antigo: "apagado"
          }
        },
        {
          texto: "O código agora sai do celular novo. Nenhum dia sem acesso.",
          destaque: "conta",
          estados: {
            conta: "protegido"
          },
          mensagens: [
            {
              de: "novo",
              para: "conta",
              rotulo: "código",
              icone: "codigo",
              tom: "ok"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Apagou antes",
          passos: [
            {
              texto: "O Marcos apaga o celular antigo primeiro. O app autenticador vai junto.",
              destaque: "antigo",
              estados: {
                antigo: "desligado"
              },
              detalhes: {
                antigo: "apagado com o app"
              }
            },
            {
              texto: "No celular novo não há app cadastrado. A conta pede o código, e ele não tem.",
              destaque: "conta",
              estados: {
                conta: "bloqueado"
              },
              detalhes: {
                conta: "trancado fora"
              },
              mensagens: [
                {
                  de: "novo",
                  para: "conta",
                  rotulo: "sem código",
                  icone: "alerta",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Sem códigos de recuperação, só resta pedir à TI e esperar a liberação.",
              destaque: "ti",
              mensagens: [
                {
                  de: "marcos",
                  para: "ti",
                  rotulo: "chamado",
                  icone: "ligacao",
                  tom: "aviso"
                }
              ]
            }
          ]
        },
        {
          rotulo: "Perdeu, com códigos guardados",
          passos: [
            {
              texto: "O celular é perdido. O app vai junto, mas os códigos estão no gerenciador de senhas.",
              destaque: "antigo",
              estados: {
                antigo: "desligado"
              },
              detalhes: {
                antigo: "perdido"
              }
            },
            {
              texto: "O Marcos avisa a TI e entra com um código de recuperação, de uso único.",
              destaque: "cofre",
              mensagens: [
                {
                  de: "marcos",
                  para: "ti",
                  rotulo: "perdi o celular",
                  icone: "ligacao",
                  tom: "ok"
                },
                {
                  de: "cofre",
                  para: "conta",
                  rotulo: "código de uso único",
                  icone: "senha",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "Já dentro, cadastra o app no celular novo. O código usado não vale mais.",
              destaque: "novo",
              estados: {
                novo: "ativo",
                conta: "protegido"
              },
              mensagens: [
                {
                  de: "novo",
                  para: "conta",
                  rotulo: "app cadastrado",
                  icone: "codigo",
                  tom: "ok"
                }
              ]
            }
          ]
        },
        {
          rotulo: "Códigos numa foto",
          passos: [
            {
              texto: "Os códigos estavam numa foto, na galeria do celular.",
              destaque: "antigo",
              detalhes: {
                antigo: "foto dos códigos"
              }
            },
            {
              texto: "O celular é perdido, e os códigos vão junto, exatamente quando seriam necessários.",
              destaque: "conta",
              estados: {
                antigo: "desligado",
                conta: "bloqueado"
              },
              detalhes: {
                antigo: "perdido",
                conta: "trancado fora"
              }
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "autenticador: Senhas 02 · O código é a chave",
    visual: {
      componente: "autenticador",
      cena: "fadiga",
      conta: "marcos@daten.com.br",
      tentativas: 6,
      hora: "23:10"
    },
  },
  {
    titulo: "autenticador: Senhas 02 · Na Daten",
    visual: {
      componente: "autenticador",
      cena: "telefone",
      conta: "fabio.alves@daten.com.br",
      quemLiga: "Rafael",
      ramal: "Ramal 4410 · TI Daten"
    },
  },
  {
    titulo: "fluxo: Senhas 03 · Quando o problema é o site dos outros",
    visual: {
      componente: "fluxo",
      titulo: "Como uma lista de senhas vaza",
      nos: [
        {
          id: "invasor",
          tipo: "atacante",
          rotulo: "Invasor",
          x: 10,
          y: 20
        },
        {
          id: "loja",
          tipo: "site",
          rotulo: "CompraFácil",
          detalhe: "loja online",
          x: 40,
          y: 20
        },
        {
          id: "base",
          tipo: "banco-dados",
          rotulo: "Cadastro da loja",
          detalhe: "e-mails e senhas",
          x: 40,
          y: 75
        },
        {
          id: "lista",
          tipo: "documento",
          rotulo: "Lista vazada",
          x: 68,
          y: 75
        },
        {
          id: "compradores",
          tipo: "atacante",
          rotulo: "Compradores da lista",
          x: 90,
          y: 40
        },
        {
          id: "voce",
          tipo: "pessoa",
          rotulo: "Você",
          detalhe: "cliente da loja",
          x: 10,
          y: 75
        }
      ],
      ligacoes: [
        {
          de: "voce",
          para: "loja",
          rotulo: "seu cadastro",
          tracejada: true
        }
      ],
      passos: [
        {
          texto: "Você criou conta na loja há anos. Seu e-mail e sua senha estão no cadastro dela.",
          destaque: "base",
          mensagens: [
            {
              de: "voce",
              para: "base",
              rotulo: "e-mail + senha",
              icone: "senha"
            }
          ]
        },
        {
          texto: "Um invasor explora uma falha da loja e entra no servidor.",
          destaque: "loja",
          estados: {
            loja: "comprometido"
          },
          mensagens: [
            {
              de: "invasor",
              para: "loja",
              rotulo: "falha da loja",
              icone: "comando",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Ele copia o cadastro inteiro. Vira uma lista de e-mails e senhas.",
          destaque: "lista",
          estados: {
            base: "comprometido"
          },
          mensagens: [
            {
              de: "base",
              para: "lista",
              rotulo: "cópia",
              icone: "dados",
              tom: "risco"
            }
          ]
        },
        {
          texto: "A lista é vendida e trocada na internet. Você não fez nada de errado e nem ficou sabendo.",
          destaque: "compradores",
          estados: {
            compradores: "ativo"
          },
          mensagens: [
            {
              de: "lista",
              para: "compradores",
              rotulo: "vendida",
              icone: "dinheiro",
              tom: "risco"
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Senhas 03 · A mesma chave em todas as portas",
    visual: {
      componente: "fluxo",
      titulo: "A CompraFácil vazou",
      rotulo: "Mesma senha em tudo",
      nos: [
        {
          id: "lista",
          tipo: "documento",
          rotulo: "Lista da CompraFácil",
          detalhe: "seu e-mail + senha",
          x: 10,
          y: 50
        },
        {
          id: "programa",
          tipo: "servidor",
          rotulo: "Programa de teste",
          x: 38,
          y: 50
        },
        {
          id: "pessoal",
          tipo: "email",
          rotulo: "E-mail pessoal",
          x: 80,
          y: 12
        },
        {
          id: "outlook",
          tipo: "nuvem",
          rotulo: "Outlook da Daten",
          x: 88,
          y: 50
        },
        {
          id: "banco",
          tipo: "banco",
          rotulo: "App do banco",
          x: 80,
          y: 88
        }
      ],
      passos: [
        {
          texto: "O programa pega o par e-mail + senha da lista vazada.",
          destaque: "programa",
          mensagens: [
            {
              de: "lista",
              para: "programa",
              rotulo: "e-mail + senha",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "E testa o mesmo par em outros serviços, um atrás do outro.",
          destaque: "programa",
          estados: {
            programa: "ativo"
          },
          mensagens: [
            {
              de: "programa",
              para: "pessoal",
              rotulo: "mesmo par",
              icone: "senha",
              tom: "risco"
            },
            {
              de: "programa",
              para: "outlook",
              rotulo: "mesmo par",
              icone: "senha",
              tom: "risco"
            },
            {
              de: "programa",
              para: "banco",
              rotulo: "mesmo par",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Onde a senha é a mesma, a porta abre. Uma loja vazou; três contas caíram.",
          destaque: "outlook",
          estados: {
            pessoal: "comprometido",
            outlook: "comprometido",
            banco: "comprometido"
          }
        }
      ],
      alternativas: [
        {
          rotulo: "Senha única em cada serviço",
          passos: [
            {
              texto: "O programa pega o par e-mail + senha da lista vazada.",
              destaque: "programa",
              mensagens: [
                {
                  de: "lista",
                  para: "programa",
                  rotulo: "e-mail + senha",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "E testa o mesmo par nos outros serviços.",
              destaque: "programa",
              estados: {
                programa: "ativo"
              },
              mensagens: [
                {
                  de: "programa",
                  para: "pessoal",
                  rotulo: "mesmo par",
                  icone: "senha",
                  tom: "risco"
                },
                {
                  de: "programa",
                  para: "outlook",
                  rotulo: "mesmo par",
                  icone: "senha",
                  tom: "risco"
                },
                {
                  de: "programa",
                  para: "banco",
                  rotulo: "mesmo par",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Nenhuma porta abre. O vazamento fica na loja.",
              destaque: "outlook",
              estados: {
                pessoal: "protegido",
                outlook: "protegido",
                banco: "protegido"
              },
              cortes: [
                "programa>pessoal",
                "programa>outlook",
                "programa>banco"
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Senhas 03 · Variações não enganam",
    visual: {
      componente: "fluxo",
      titulo: "Uma base, um sufixo trocado",
      rotulo: "Variações da mesma base",
      nos: [
        {
          id: "lista",
          tipo: "documento",
          rotulo: "Lista da loja",
          detalhe: "Girafa-Tijolo!Loja",
          x: 10,
          y: 50
        },
        {
          id: "programa",
          tipo: "servidor",
          rotulo: "Programa de teste",
          x: 38,
          y: 50
        },
        {
          id: "outlook",
          tipo: "nuvem",
          rotulo: "Outlook da Daten",
          detalhe: "Girafa-Tijolo!Daten",
          x: 85,
          y: 15
        },
        {
          id: "banco",
          tipo: "banco",
          rotulo: "App do banco",
          detalhe: "Girafa-Tijolo!Banco",
          x: 85,
          y: 85
        }
      ],
      passos: [
        {
          texto: "No vazamento da loja, o atacante vê Girafa-Tijolo!Loja.",
          destaque: "lista",
          mensagens: [
            {
              de: "lista",
              para: "programa",
              rotulo: "Girafa-Tijolo!Loja",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "O programa troca o sufixo pelo nome de outros serviços. É uma das primeiras coisas que ele testa.",
          destaque: "programa",
          estados: {
            programa: "ativo"
          },
          mensagens: [
            {
              de: "programa",
              para: "outlook",
              rotulo: "Girafa-Tijolo!Daten",
              icone: "senha",
              tom: "risco"
            },
            {
              de: "programa",
              para: "banco",
              rotulo: "Girafa-Tijolo!Banco",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "As duas contas caem. Para o programa, era a mesma senha com um sufixo óbvio.",
          destaque: "outlook",
          estados: {
            outlook: "comprometido",
            banco: "comprometido"
          }
        }
      ],
      alternativas: [
        {
          rotulo: "Senhas sem parte em comum",
          passos: [
            {
              texto: "No vazamento da loja, o atacante vê uma senha gerada para ela: Hn4!pW8z#Kq2.",
              destaque: "lista",
              mensagens: [
                {
                  de: "lista",
                  para: "programa",
                  rotulo: "Hn4!pW8z#Kq2",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "Não há base para variar. Nada nela diz como são as outras.",
              destaque: "programa",
              estados: {
                outlook: "protegido",
                banco: "protegido"
              },
              cortes: [
                "programa>outlook",
                "programa>banco"
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "caixa-email: Senhas 03 · Como saber se vazou",
    visual: {
      componente: "caixa-email",
      titulo: "Dois avisos de vazamento. Qual é golpe?",
      conta: "ana.souza@email.com",
      modo: "classificar",
      emails: [
        {
          id: "falso",
          nome: "EntregaJá Segurança",
          endereco: "seguranca@entregaja-alerta.com",
          assunto: "Sua senha foi exposta",
          hora: "08:05",
          legitimo: false,
          veredito: "Golpe. O domínio é entregaja-alerta.com, e o link leva a uma página que rouba a senha nova.",
          corpo: [
            "Detectamos que sua senha foi exposta num vazamento. Crie uma nova agora para proteger sua conta.",
            "{{trocar}}"
          ],
          links: [
            {
              id: "trocar",
              texto: "Criar nova senha",
              destino: "https://entregaja-alerta.com/nova-senha",
              botao: true,
              marca: "EntregaJá"
            }
          ],
          acoes: [
            {
              rotulo: "Abrir o site digitando o endereço",
              cena: "resultado",
              tom: "ok",
              titulo: "Seguro nos dois casos",
              texto: "Você digitou entregaja.com.br e trocou a senha em Conta > Segurança. Se o aviso era falso, nada foi entregue; se era verdadeiro, a troca está feita."
            }
          ]
        },
        {
          id: "real",
          nome: "EntregaJá",
          endereco: "no-reply@entregaja.com.br",
          assunto: "Aviso de segurança sobre a sua conta",
          hora: "Ontem",
          lido: true,
          legitimo: true,
          veredito: "Legítimo. Domínio oficial, e o aviso não traz link: manda você abrir o app ou o site por conta própria.",
          corpo: [
            "Identificamos um incidente de segurança. Por precaução, troque sua senha.",
            "Abra o aplicativo ou digite entregaja.com.br no navegador e vá em Conta > Segurança. Não enviamos links por e-mail."
          ]
        }
      ]
    },
  },
  {
    titulo: "fluxo: Senhas 03 · Na Daten",
    visual: {
      componente: "fluxo",
      titulo: "A senha da loja que abriu o e-mail da Daten",
      rotulo: "O que aconteceu",
      nos: [
        {
          id: "loja",
          tipo: "site",
          rotulo: "Loja de eletrônicos",
          detalhe: "vazou",
          x: 10,
          y: 20
        },
        {
          id: "programa",
          tipo: "servidor",
          rotulo: "Programa de teste",
          x: 10,
          y: 75
        },
        {
          id: "outlook",
          tipo: "nuvem",
          rotulo: "Outlook do Bruno",
          detalhe: "Microsoft 365 da Daten",
          x: 45,
          y: 45
        },
        {
          id: "celular",
          tipo: "celular",
          rotulo: "Celular do Bruno",
          x: 45,
          y: 88
        },
        {
          id: "golpista",
          tipo: "atacante",
          rotulo: "Golpista",
          detalhe: "fora da Daten",
          x: 88,
          y: 15
        },
        {
          id: "fornecedor",
          tipo: "empresa",
          rotulo: "Fornecedores",
          x: 88,
          y: 75
        }
      ],
      passos: [
        {
          texto: "O Bruno usava a mesma senha na loja e no Outlook da Daten. A loja vazou, e o programa testa o par no Microsoft 365.",
          destaque: "outlook",
          estados: {
            loja: "comprometido",
            outlook: "comprometido"
          },
          mensagens: [
            {
              de: "loja",
              para: "programa",
              rotulo: "lista vazada",
              icone: "dados",
              tom: "risco"
            },
            {
              de: "programa",
              para: "outlook",
              rotulo: "mesmo par",
              icone: "senha",
              tom: "risco"
            }
          ]
        },
        {
          texto: "O golpista cria uma regra de encaminhamento: todo e-mail com \"boleto\" vai para fora da empresa.",
          destaque: "golpista",
          mensagens: [
            {
              de: "outlook",
              para: "golpista",
              rotulo: "e-mails com \"boleto\"",
              icone: "email",
              tom: "risco"
            }
          ]
        },
        {
          texto: "Por duas semanas ele lê as negociações. Na hora certa, manda do endereço do Bruno uma troca de conta bancária.",
          destaque: "fornecedor",
          estados: {
            fornecedor: "alerta"
          },
          mensagens: [
            {
              de: "outlook",
              para: "fornecedor",
              rotulo: "troca de conta bancária",
              icone: "dinheiro",
              tom: "risco"
            }
          ]
        }
      ],
      alternativas: [
        {
          rotulo: "Senha única",
          passos: [
            {
              texto: "A loja vaza, e o programa testa o par no Microsoft 365.",
              destaque: "outlook",
              estados: {
                loja: "comprometido"
              },
              mensagens: [
                {
                  de: "loja",
                  para: "programa",
                  rotulo: "lista vazada",
                  icone: "dados",
                  tom: "risco"
                },
                {
                  de: "programa",
                  para: "outlook",
                  rotulo: "mesmo par",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "A senha do Outlook é outra. O vazamento fica na loja.",
              destaque: "outlook",
              estados: {
                outlook: "protegido",
                fornecedor: "protegido"
              },
              cortes: [
                "programa>outlook"
              ]
            }
          ]
        },
        {
          rotulo: "Dois fatores",
          passos: [
            {
              texto: "A mesma senha está na lista, e o programa acerta a senha do Outlook.",
              destaque: "outlook",
              estados: {
                loja: "comprometido"
              },
              mensagens: [
                {
                  de: "loja",
                  para: "programa",
                  rotulo: "lista vazada",
                  icone: "dados",
                  tom: "risco"
                },
                {
                  de: "programa",
                  para: "outlook",
                  rotulo: "senha certa",
                  icone: "senha",
                  tom: "risco"
                }
              ]
            },
            {
              texto: "O Microsoft 365 pede a aprovação no celular do Bruno. Sem o celular, o programa para.",
              destaque: "celular",
              estados: {
                outlook: "protegido",
                fornecedor: "protegido"
              },
              mensagens: [
                {
                  de: "outlook",
                  para: "celular",
                  rotulo: "aprovar entrada?",
                  icone: "codigo",
                  tom: "aviso"
                }
              ]
            }
          ]
        }
      ]
    },
  },
  {
    titulo: "cofre-senhas: Senhas 04 · Ninguém decora 80 senhas",
    visual: {
      componente: "cofre-senhas",
      cena: "cofre",
      conta: "marcos@daten.com.br"
    },
  },
  {
    titulo: "cofre-senhas: Senhas 04 · O gerenciador também pega phishing",
    visual: {
      componente: "cofre-senhas",
      cena: "preencher",
      conta: "marcos@daten.com.br",
      paginas: [
        {
          endereco: "https://portal.daten.com.br/entrar",
          marca: "Portal Daten"
        },
        {
          endereco: "https://portal.daten.com.br.acesso-seguro.net/entrar",
          marca: "Portal Daten"
        },
        {
          endereco: "https://portal-daten.com/entrar",
          marca: "Portal Daten"
        },
        {
          endereco: "https://datem.com.br/entrar",
          marca: "Portal Daten"
        }
      ]
    },
  },
  {
    titulo: "cofre-senhas: Senhas 04 · A senha-mestra",
    visual: {
      componente: "cofre-senhas",
      cena: "mestra",
      conta: "marcos@daten.com.br",
      mestras: [
        "Daten2026!",
        "Girafa2024!",
        "girafa-tijolo-samba-nublado-pires"
      ]
    },
  },
  {
    titulo: "cofre-senhas: Senhas 04 · Gerada ou decorada?",
    visual: {
      componente: "cofre-senhas",
      cena: "gerar"
    },
  },
  {
    titulo: "fluxo: Senhas 04 · Na Daten",
    visual: {
      componente: "fluxo",
      titulo: "A planilha de senhas de compras",
      rotulo: "Planilha por e-mail",
      nos: [
        {
          id: "planilha",
          tipo: "documento",
          rotulo: "senhas_fornecedores.xlsx",
          detalhe: "pasta compartilhada",
          x: 12,
          y: 25
        },
        {
          id: "equipe",
          tipo: "pessoa",
          rotulo: "Equipe de compras",
          x: 12,
          y: 80
        },
        {
          id: "estagiario",
          tipo: "pessoa",
          rotulo: "Ex-estagiário",
          x: 45,
          y: 80
        },
        {
          id: "pessoal",
          tipo: "notebook",
          rotulo: "Notebook pessoal",
          x: 72,
          y: 80
        },
        {
          id: "portais",
          tipo: "site",
          rotulo: "40 portais de fornecedores",
          x: 88,
          y: 25
        },
        {
          id: "cofre",
          tipo: "cofre",
          rotulo: "Cofre compartilhado",
          detalhe: "gerenciador aprovado",
          x: 45,
          y: 25
        }
      ],
      passos: [
        {
          texto: "A planilha com o login de 40 portais é mandada por e-mail a cada novo integrante.",
          destaque: "planilha",
          mensagens: [
            {
              de: "planilha",
              para: "equipe",
              rotulo: "anexo no e-mail",
              icone: "arquivo",
              tom: "aviso"
            },
            {
              de: "planilha",
              para: "estagiario",
              rotulo: "anexo no e-mail",
              icone: "arquivo",
              tom: "aviso"
            }
          ]
        },
        {
          texto: "Um ex-estagiário leva uma cópia no notebook pessoal.",
          destaque: "pessoal",
          estados: {
            pessoal: "comprometido"
          },
          mensagens: [
            {
              de: "estagiario",
              para: "pessoal",
              rotulo: "cópia da planilha",
              icone: "arquivo",
              tom: "risco"
            }
          ]
        },
        {
          texto: "As 40 senhas precisam ser trocadas, e ninguém sabe quem mais recebeu a planilha.",
          destaque: "portais",
          estados: {
            portais: "alerta"
          },
          detalhes: {
            portais: "40 senhas a trocar"
          }
        }
      ],
      alternativas: [
        {
          rotulo: "Cofre compartilhado",
          passos: [
            {
              texto: "Cada pessoa entra no cofre com o próprio login. Ninguém recebe senha por e-mail.",
              destaque: "cofre",
              estados: {
                cofre: "protegido",
                planilha: "desligado"
              },
              mensagens: [
                {
                  de: "equipe",
                  para: "cofre",
                  rotulo: "login próprio",
                  icone: "senha",
                  tom: "ok"
                },
                {
                  de: "estagiario",
                  para: "cofre",
                  rotulo: "login próprio",
                  icone: "senha",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "O cofre preenche a senha no portal certo e registra quem usou cada uma.",
              destaque: "portais",
              mensagens: [
                {
                  de: "cofre",
                  para: "portais",
                  rotulo: "preenche e registra",
                  icone: "ok",
                  tom: "ok"
                }
              ]
            },
            {
              texto: "O estagiário sai e o acesso dele é retirado. Não há cópia para levar.",
              destaque: "estagiario",
              estados: {
                estagiario: "bloqueado",
                portais: "protegido"
              },
              cortes: [
                "estagiario>cofre"
              ]
            }
          ]
        }
      ]
    },
  },
];
