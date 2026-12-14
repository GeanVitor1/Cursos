using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;

namespace Cursos.Conteudo.Pacotes;

/// <summary>
/// Lê e valida uma simulação prática (<c>cursos/&lt;id&gt;/simulacoes/*.json</c>, PLANO-TECNICO 2.6) e separa o que
/// pode ir para o navegador (palco, classes, critérios, perguntas) do gabarito (pontos, respostas, explicações),
/// que só o servidor vê. O motor é o de inspeção do protótipo: a pessoa marca pontos no palco, classifica cada um,
/// decide o que fazer e por quê.
/// </summary>
/// <remarks>
/// O palco é um <b>cenário embutido</b> (desenho fixo portado do protótipo: <c>placa</c> ou <c>monitor</c>) ou uma
/// <b>imagem</b> da pasta <c>midia/</c> (com variantes opcionais, uma imagem por variante). SVG de conteúdo não é
/// aceito (pode carregar script).
/// </remarks>
internal static class LeitorSimulacao
{
    public const int MaxTexto = 1000;

    /// <summary>Cenários embutidos no front: tamanho do desenho (unidades do viewBox) e área inspecionável.</summary>
    public static readonly IReadOnlyDictionary<string, (int Largura, int Altura, int[] Area)> Cenarios =
        new Dictionary<string, (int, int, int[])>(StringComparer.Ordinal)
        {
            ["placa"] = (800, 560, [30, 30, 770, 530]),
            ["monitor"] = (1000, 680, [90, 44, 910, 504]),
        };

    /// <summary>Padrões de teste do cenário <c>monitor</c> (desenhados pelo front).</summary>
    public static readonly IReadOnlySet<string> PadroesMonitor =
        new HashSet<string>(["branco", "preto", "vermelho", "verde", "azul", "cinza", "gradiente", "grade"], StringComparer.Ordinal);

    private static readonly JsonSerializerOptions Opcoes = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
    };

    public sealed record Resultado(string ConteudoJson, string GabaritoJson);

    public static Resultado? Ler(string json, string onde, Func<string, MidiaPacote?> resolverMidia, List<Problema> problemas)
    {
        SimulacaoJson? s;
        try
        {
            s = JsonSerializer.Deserialize<SimulacaoJson>(json, Opcoes);
        }
        catch (JsonException ex)
        {
            problemas.Add(new Problema(onde, $"JSON inválido: {ex.Message}"));
            return null;
        }

        if (s is null)
        {
            problemas.Add(new Problema(onde, "Simulação vazia."));
            return null;
        }

        var antes = problemas.Count(p => p.Erro);
        void Erro(string msg) => problemas.Add(new Problema(onde, msg));

        if (s.Tipo is not (null or "inspecao"))
        {
            Erro($"tipo inválido: \"{s.Tipo}\". O único motor disponível é inspecao.");
        }

        if (string.IsNullOrWhiteSpace(s.Titulo) || s.Titulo.Length > LeitorPacotes.MaxTitulo)
        {
            Erro($"titulo é obrigatório, até {LeitorPacotes.MaxTitulo} caracteres.");
        }

        Texto(s.Subtitulo, "subtitulo", Erro);
        Texto(s.Licao, "licao", Erro);
        if (s.Minutos is < 1 or > 60)
        {
            Erro("minutos deve ficar entre 1 e 60.");
        }

        var notaMinima = s.NotaMinima ?? 70;
        if (notaMinima is < 1 or > 100)
        {
            Erro("notaMinima deve ficar entre 1 e 100.");
        }

        // Palco
        var palco = s.Palco;
        int largura = 0, altura = 0;
        int[] area = [];
        var palcoPublico = new JsonObject();
        var variantes = new HashSet<string>(StringComparer.Ordinal);
        if (palco is null)
        {
            Erro("Informe o palco (cenario ou imagem).");
        }
        else if ((palco.Cenario is null) == (palco.Imagem is null))
        {
            Erro("No palco, informe cenario (placa ou monitor) ou imagem, um dos dois.");
        }
        else if (palco.Cenario is { } cenario)
        {
            if (!Cenarios.TryGetValue(cenario, out var c))
            {
                Erro($"Cenário desconhecido: \"{cenario}\". Use placa ou monitor.");
            }
            else
            {
                (largura, altura, area) = (c.Largura, c.Altura, c.Area);
                palcoPublico["cenario"] = cenario;
            }

            if (palco.Largura is not null || palco.Altura is not null || palco.Area is not null)
            {
                Erro("Com cenario, largura, altura e area são as do desenho embutido: não informe.");
            }

            if (palco.Variantes is not null)
            {
                Erro("Com cenario, as variantes são as do desenho embutido (monitor: padrões de teste).");
            }

            if (cenario == "monitor")
            {
                variantes.UnionWith(PadroesMonitor);
            }
        }
        else
        {
            var img = resolverMidia(palco.Imagem!);
            if (img is null || !img.ContentType.StartsWith("image/", StringComparison.Ordinal))
            {
                Erro($"Imagem do palco não encontrada: \"{palco.Imagem}\". Use uma imagem da pasta midia/.");
            }

            palcoPublico["imagem"] = img?.Hash ?? "";
            if (palco.Largura is not (>= 100 and <= 4000) || palco.Altura is not (>= 100 and <= 4000))
            {
                Erro("Com imagem, informe largura e altura (100 a 4000): é o sistema de coordenadas dos pontos.");
            }

            largura = palco.Largura ?? 0;
            altura = palco.Altura ?? 0;
            area = palco.Area is { Count: 4 } a ? [.. a] : [0, 0, largura, altura];
            if (palco.Area is not null and not { Count: 4 })
            {
                Erro("area deve ter 4 números: [x1, y1, x2, y2].");
            }

            var listaVariantes = new JsonArray();
            foreach (var v in palco.Variantes ?? [])
            {
                if (v.Id is null || !IdValido(v.Id) || !variantes.Add(v.Id))
                {
                    Erro($"Variante com id inválido ou repetido: \"{v.Id}\".");
                    continue;
                }

                var vi = v.Imagem is null ? null : resolverMidia(v.Imagem);
                if (vi is null || !vi.ContentType.StartsWith("image/", StringComparison.Ordinal))
                {
                    Erro($"Variante {v.Id}: imagem não encontrada (\"{v.Imagem}\").");
                }

                if (string.IsNullOrWhiteSpace(v.Titulo) || v.Titulo.Length > 60)
                {
                    Erro($"Variante {v.Id}: titulo obrigatório, até 60 caracteres.");
                }

                Texto(v.Dica, $"variante {v.Id}: dica", Erro);
                if (v.Cor is not null && !System.Text.RegularExpressions.Regex.IsMatch(v.Cor, "^#[0-9a-fA-F]{6}$"))
                {
                    Erro($"Variante {v.Id}: cor no formato #RRGGBB.");
                }

                listaVariantes.Add(new JsonObject { ["id"] = v.Id, ["titulo"] = v.Titulo?.Trim(), ["cor"] = v.Cor, ["imagem"] = vi?.Hash ?? "", ["dica"] = Limpar(v.Dica) });
            }

            if (listaVariantes.Count > 0)
            {
                palcoPublico["variantes"] = listaVariantes;
            }
        }

        if (area.Length == 4 && (area[0] < 0 || area[1] < 0 || area[2] > largura || area[3] > altura || area[0] >= area[2] || area[1] >= area[3]))
        {
            Erro("area fora do palco: use [x1, y1, x2, y2] com x1 < x2 ≤ largura e y1 < y2 ≤ altura.");
        }

        var lupa = palco?.Lupa ?? [2, 3, 4];
        if (lupa.Count is < 1 or > 4 || lupa.Any(z => z is < 2 or > 8))
        {
            Erro("lupa: de 1 a 4 aumentos entre 2 e 8 (ex.: [2, 3, 4]).");
        }

        Texto(palco?.ForaDaArea, "palco.foraDaArea", Erro);
        palcoPublico["largura"] = largura;
        palcoPublico["altura"] = altura;
        palcoPublico["area"] = new JsonArray([.. area.Select(n => (JsonNode?)n)]);
        palcoPublico["lupa"] = new JsonArray([.. lupa.Select(n => (JsonNode?)n)]);
        palcoPublico["foraDaArea"] = Limpar(palco?.ForaDaArea) ?? "Marque pontos dentro da área de inspeção.";

        // Classes e critérios
        var classes = s.Classes ?? [];
        var idsClasses = new HashSet<string>(StringComparer.Ordinal);
        var classesPublicas = new JsonArray();
        if (classes.Count is < 2 or > 10)
        {
            Erro("Informe de 2 a 10 classes (os tipos de defeito e a classe aceitável).");
        }

        foreach (var c in classes)
        {
            if (c.Id is null || !IdValido(c.Id) || !idsClasses.Add(c.Id))
            {
                Erro($"Classe com id inválido ou repetido: \"{c.Id}\".");
                continue;
            }

            if (string.IsNullOrWhiteSpace(c.Titulo) || c.Titulo.Length > 80)
            {
                Erro($"Classe {c.Id}: titulo obrigatório, até 80 caracteres.");
            }

            classesPublicas.Add(new JsonObject
            {
                ["id"] = c.Id,
                ["titulo"] = c.Titulo?.Trim(),
                ["curto"] = Limpar(c.Curto) ?? c.Titulo?.Trim(),
                ["aceitavel"] = c.Aceitavel == true,
            });
        }

        var aceitaveis = classes.Where(c => c.Aceitavel == true).Select(c => c.Id).ToList();
        if (aceitaveis.Count != 1)
        {
            Erro("Marque exatamente uma classe com aceitavel: true (\"sem defeito\").");
        }

        var aceitavel = aceitaveis.FirstOrDefault() ?? "";
        var criterios = new JsonArray();
        foreach (var cr in s.Criterios ?? [])
        {
            if (cr.Classe is null || !idsClasses.Contains(cr.Classe))
            {
                Erro($"Critério com classe desconhecida: \"{cr.Classe}\".");
            }

            if (string.IsNullOrWhiteSpace(cr.Titulo) || string.IsNullOrWhiteSpace(cr.Texto))
            {
                Erro("Cada critério precisa de titulo e texto.");
            }

            Texto(cr.Texto, "criterio.texto", Erro);
            criterios.Add(new JsonObject { ["classe"] = cr.Classe, ["titulo"] = cr.Titulo?.Trim(), ["texto"] = cr.Texto?.Trim() });
        }

        // Pontos (gabarito)
        var pontos = s.Pontos ?? [];
        var idsPontos = new HashSet<string>(StringComparer.Ordinal);
        var pontosGabarito = new JsonArray();
        foreach (var p in pontos)
        {
            var nome = $"ponto {p.Id}";
            if (p.Id is null || !IdValido(p.Id) || !idsPontos.Add(p.Id))
            {
                Erro($"Ponto com id inválido ou repetido: \"{p.Id}\".");
                continue;
            }

            var defeito = p.Defeito ?? true;
            var classe = p.Classe ?? (defeito ? null : aceitavel);
            if (classe is null || !idsClasses.Contains(classe))
            {
                Erro($"{nome}: classe desconhecida (\"{p.Classe}\").");
            }
            else if (defeito == (classe == aceitavel))
            {
                Erro($"{nome}: defeito: true precisa de uma classe de defeito; defeito: false é da classe aceitável.");
            }

            if (string.IsNullOrWhiteSpace(p.Rotulo) || p.Rotulo.Length > 120)
            {
                Erro($"{nome}: rotulo obrigatório, até 120 caracteres.");
            }

            var temCirculo = p.X is not null || p.Y is not null || p.R is not null;
            if (temCirculo == (p.Caixa is not null))
            {
                Erro($"{nome}: informe x, y e r (círculo) ou caixa [x1, y1, x2, y2], um dos dois.");
            }
            else if (temCirculo && (p.X is null || p.Y is null || p.R is not (>= 3 and <= 300) || !Dentro(p.X.Value, p.Y.Value, area)))
            {
                Erro($"{nome}: x e y dentro da área e r entre 3 e 300.");
            }
            else if (p.Caixa is { } cx && (cx.Count != 4 || cx[0] >= cx[2] || cx[1] >= cx[3] || !Dentro(cx[0], cx[1], area) || !Dentro(cx[2], cx[3], area)))
            {
                Erro($"{nome}: caixa [x1, y1, x2, y2] dentro da área, com x1 < x2 e y1 < y2.");
            }

            if (defeito && string.IsNullOrWhiteSpace(p.Acerto))
            {
                Erro($"{nome}: escreva acerto (o que aparece quando a pessoa classifica certo).");
            }

            if (defeito && string.IsNullOrWhiteSpace(p.NaoEncontrado))
            {
                Erro($"{nome}: escreva naoEncontrado (explicação no resultado quando a pessoa não acha o defeito).");
            }

            if (!defeito && string.IsNullOrWhiteSpace(p.FalsoPositivo))
            {
                Erro($"{nome}: escreva falsoPositivo (por que isto é aceitável).");
            }

            foreach (var t in new[] { p.Acerto, p.Erro, p.NaoEncontrado, p.FalsoPositivo, p.Dica })
            {
                Texto(t, nome, Erro);
            }

            var porClasse = new JsonObject();
            foreach (var (k, v) in p.PorClasse ?? [])
            {
                if (!idsClasses.Contains(k))
                {
                    Erro($"{nome}: porClasse cita a classe desconhecida \"{k}\".");
                }

                Texto(v, nome, Erro);
                porClasse[k] = v.Trim();
            }

            if (p.Variante is not null && !variantes.Contains(p.Variante))
            {
                Erro($"{nome}: variante \"{p.Variante}\" não existe no palco.");
            }

            var g = new JsonObject
            {
                ["id"] = p.Id,
                ["defeito"] = defeito,
                ["classe"] = classe,
                ["rotulo"] = p.Rotulo?.Trim(),
                ["acerto"] = Limpar(p.Acerto),
                ["erro"] = Limpar(p.Erro),
                ["porClasse"] = porClasse,
                ["naoEncontrado"] = Limpar(p.NaoEncontrado),
                ["falsoPositivo"] = Limpar(p.FalsoPositivo),
                ["dica"] = Limpar(p.Dica),
                ["variante"] = p.Variante,
            };
            if (temCirculo)
            {
                g["x"] = p.X;
                g["y"] = p.Y;
                g["r"] = p.R;
            }
            else if (p.Caixa is { Count: 4 } caixa)
            {
                g["caixa"] = new JsonArray([.. caixa.Select(n => (JsonNode?)n)]);
            }

            pontosGabarito.Add(g);
        }

        var totalDefeitos = pontos.Count(p => p.Defeito ?? true);
        if (totalDefeitos == 0)
        {
            Erro("A simulação precisa de ao menos um ponto com defeito: true.");
        }

        if (pontos.Count > 30)
        {
            Erro("No máximo 30 pontos por simulação.");
        }

        // Decisão
        var decisaoPublica = new JsonObject();
        var decisaoGabarito = new JsonObject();
        if (s.Decisao is { } d)
        {
            if (string.IsNullOrWhiteSpace(d.Pergunta))
            {
                Erro("decisao.pergunta é obrigatória.");
            }

            decisaoPublica["pergunta"] = d.Pergunta?.Trim();
            (decisaoPublica["acoes"], decisaoGabarito["acoes"]) = Opcoes2(d.Acoes, "decisao.acoes", obrigatoria: true, Erro);
            if (d.Porques is not null)
            {
                (decisaoPublica["porques"], decisaoGabarito["porques"]) = Opcoes2(d.Porques, "decisao.porques", obrigatoria: true, Erro);
            }
        }

        var vazio = s.MarcacaoVazia;
        Texto(vazio?.Defeito, "marcacaoVazia.defeito", Erro);
        Texto(vazio?.Aceitavel, "marcacaoVazia.aceitavel", Erro);

        if (problemas.Count(p => p.Erro) > antes)
        {
            return null;
        }

        var publico = new JsonObject
        {
            ["tipo"] = "inspecao",
            ["titulo"] = s.Titulo!.Trim(),
            ["subtitulo"] = Limpar(s.Subtitulo),
            ["minutos"] = s.Minutos ?? 5,
            ["palco"] = palcoPublico,
            ["permitirCaixa"] = s.PermitirCaixa ?? pontos.Any(p => p.Caixa is not null),
            ["classes"] = classesPublicas,
            ["criterios"] = criterios,
            ["totalDefeitos"] = totalDefeitos,
            ["notaMinima"] = notaMinima,
            ["decisao"] = s.Decisao is null ? null : decisaoPublica,
        };
        var gabarito = new JsonObject
        {
            ["notaMinima"] = notaMinima,
            ["aceitavel"] = aceitavel,
            ["area"] = new JsonArray([.. area.Select(n => (JsonNode?)n)]),
            ["tolerancia"] = s.Tolerancia ?? 6,
            ["pontos"] = pontosGabarito,
            ["decisao"] = s.Decisao is null ? null : decisaoGabarito,
            ["licao"] = Limpar(s.Licao),
            ["marcacaoVazia"] = new JsonObject
            {
                ["defeito"] = Limpar(vazio?.Defeito) ?? "Não há defeito neste ponto.",
                ["aceitavel"] = Limpar(vazio?.Aceitavel) ?? "Certo: não há nada de errado aqui.",
            },
        };
        return new Resultado(publico.ToJsonString(), gabarito.ToJsonString());
    }

    private static (JsonArray Publicas, JsonArray Gabarito) Opcoes2(List<OpcaoJson>? opcoes, string nome, bool obrigatoria, Action<string> erro)
    {
        var publicas = new JsonArray();
        var gabarito = new JsonArray();
        if (opcoes is null or { Count: < 2 or > 6 })
        {
            if (obrigatoria)
            {
                erro($"{nome}: de 2 a 6 opções.");
            }

            return (publicas, gabarito);
        }

        if (opcoes.Count(o => o.Correta == true) != 1)
        {
            erro($"{nome}: marque exatamente uma opção com correta: true.");
        }

        for (var n = 0; n < opcoes.Count; n++)
        {
            var o = opcoes[n];
            var id = ((char)('a' + n)).ToString();
            if (string.IsNullOrWhiteSpace(o.Texto) || o.Texto.Length > LeitorPacotes.MaxTextoAlternativa)
            {
                erro($"{nome} {id}: texto obrigatório, até {LeitorPacotes.MaxTextoAlternativa} caracteres.");
            }

            Texto(o.Explicacao, $"{nome} {id}: explicacao", erro);
            publicas.Add(new JsonObject { ["id"] = id, ["texto"] = o.Texto?.Trim() });
            gabarito.Add(new JsonObject { ["id"] = id, ["correta"] = o.Correta == true, ["explicacao"] = Limpar(o.Explicacao) });
        }

        return (publicas, gabarito);
    }

    private static bool Dentro(int x, int y, int[] area) =>
        area.Length == 4 && x >= area[0] && x <= area[2] && y >= area[1] && y <= area[3];

    private static void Texto(string? texto, string nome, Action<string> erro)
    {
        if (texto is { Length: > MaxTexto })
        {
            erro($"{nome}: texto com mais de {MaxTexto} caracteres.");
        }
    }

    private static bool IdValido(string id) => id.Length <= 40 && System.Text.RegularExpressions.Regex.IsMatch(id, "^[a-z0-9]+(-[a-z0-9]+)*$");

    private static string? Limpar(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

#pragma warning disable CA2227, CA1002, CA1812 // classes de desserialização
    private sealed class SimulacaoJson
    {
        public string? Tipo { get; set; }

        public string? Titulo { get; set; }

        public string? Subtitulo { get; set; }

        public int? Minutos { get; set; }

        public int? NotaMinima { get; set; }

        public int? Tolerancia { get; set; }

        public bool? PermitirCaixa { get; set; }

        public string? Licao { get; set; }

        public PalcoJson? Palco { get; set; }

        public List<ClasseJson>? Classes { get; set; }

        public List<CriterioJson>? Criterios { get; set; }

        public List<PontoJson>? Pontos { get; set; }

        public DecisaoJson? Decisao { get; set; }

        public VazioJson? MarcacaoVazia { get; set; }

        [JsonPropertyName("$schema")]
        public string? Schema { get; set; }
    }

    private sealed class PalcoJson
    {
        public string? Cenario { get; set; }

        public string? Imagem { get; set; }

        public int? Largura { get; set; }

        public int? Altura { get; set; }

        public List<int>? Area { get; set; }

        public List<int>? Lupa { get; set; }

        public string? ForaDaArea { get; set; }

        public List<VarianteJson>? Variantes { get; set; }
    }

    private sealed class VarianteJson
    {
        public string? Id { get; set; }

        public string? Titulo { get; set; }

        public string? Cor { get; set; }

        public string? Imagem { get; set; }

        public string? Dica { get; set; }
    }

    private sealed class ClasseJson
    {
        public string? Id { get; set; }

        public string? Titulo { get; set; }

        public string? Curto { get; set; }

        public bool? Aceitavel { get; set; }
    }

    private sealed class CriterioJson
    {
        public string? Classe { get; set; }

        public string? Titulo { get; set; }

        public string? Texto { get; set; }
    }

    private sealed class PontoJson
    {
        public string? Id { get; set; }

        public int? X { get; set; }

        public int? Y { get; set; }

        public int? R { get; set; }

        public List<int>? Caixa { get; set; }

        public bool? Defeito { get; set; }

        public string? Classe { get; set; }

        public string? Rotulo { get; set; }

        public string? Acerto { get; set; }

        public string? Erro { get; set; }

        public Dictionary<string, string>? PorClasse { get; set; }

        public string? NaoEncontrado { get; set; }

        public string? FalsoPositivo { get; set; }

        public string? Dica { get; set; }

        public string? Variante { get; set; }
    }

    private sealed class DecisaoJson
    {
        public string? Pergunta { get; set; }

        public List<OpcaoJson>? Acoes { get; set; }

        public List<OpcaoJson>? Porques { get; set; }
    }

    private sealed class OpcaoJson
    {
        public string? Texto { get; set; }

        public bool? Correta { get; set; }

        public string? Explicacao { get; set; }
    }

    private sealed class VazioJson
    {
        public string? Defeito { get; set; }

        public string? Aceitavel { get; set; }
    }
#pragma warning restore CA2227, CA1002, CA1812
}
