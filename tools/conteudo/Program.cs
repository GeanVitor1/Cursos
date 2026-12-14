using System.CommandLine;
using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;
using Cursos.Conteudo.Pacotes;

// td-conteudo: conteúdo como código.
//   validar   confere schema, ids, links, mídias, Markdown sem HTML e o padrão de qualidade das lições.
//   exportar  valida e grava o JSON que o site lê (web/public/conteudo/). Rode depois de mudar qualquer curso.
//   exportar-visuais  lista as cenas (visual:) para a coleta das falas da narração.
//
// Rode da raiz do repositório:  dotnet run --project tools/conteudo -- validar

var pasta = new Argument<DirectoryInfo>("pasta") { Description = "Pasta do conteúdo (ex.: conteudo)", DefaultValueFactory = _ => new DirectoryInfo("conteudo") };
var verificarVideos = new Option<bool>("--verificar-videos") { Description = "Confere no YouTube/Vimeo se cada vídeo existe (precisa de internet)." };
var validar = new Command("validar", "Valida o conteúdo sem gravar nada") { pasta, verificarVideos };
validar.SetAction(async (r, ct) =>
{
    var leitura = LeitorPacotes.Ler(r.GetValue(pasta)!.FullName);
    var problemas = leitura.Problemas.ToList();
    if (r.GetValue(verificarVideos))
    {
        problemas.AddRange(await VerificarVideosAsync(r.GetValue(pasta)!, ct));
    }

    return Relatar(leitura.Pacote, problemas);
});

var destino = new Option<DirectoryInfo>("--saida") { Description = "Pasta de saída", DefaultValueFactory = _ => new DirectoryInfo("web/public/conteudo") };
var exportar = new Command("exportar", "Valida e grava o conteúdo em JSON para o site (web/public/conteudo/)") { pasta, destino };
exportar.SetAction(async (r, ct) =>
{
    var leitura = LeitorPacotes.Ler(r.GetValue(pasta)!.FullName);
    var codigo = Relatar(leitura.Pacote, leitura.Problemas.ToList());
    if (codigo != 0)
    {
        Console.Error.WriteLine("Conteúdo inválido: nada foi exportado.");
        return codigo;
    }

    var saida = r.GetValue(destino)!;
    await Exportador.GravarAsync(leitura.Pacote, saida, ct);
    Console.WriteLine($"Exportado em {saida.FullName}");
    return 0;
});

// Narração por voz das cenas: lista as cenas de todos os cursos para a página /dev/narracoes juntar as falas
// (o texto de cada passo pode ser calculado pelo componente, então quem sabe as falas é o front).
var saidaVisuais = new Option<FileInfo>("--saida") { Description = "Arquivo JSON de saída", DefaultValueFactory = _ => new FileInfo("web/public/dev-narracoes/cenas.json") };
var exportarVisuais = new Command("exportar-visuais", "Exporta as cenas (visual:) de todos os cursos em JSON, para a coleta das falas da narração") { pasta, saidaVisuais };
exportarVisuais.SetAction(async (r, ct) =>
{
    var leitura = LeitorPacotes.Ler(r.GetValue(pasta)!.FullName);
    var cenas = new JsonArray();
    foreach (var curso in leitura.Pacote.Cursos)
    {
        for (var m = 0; m < curso.Modulos.Count; m++)
        {
            for (var t = 0; t < curso.Modulos[m].Telas.Count; t++)
            {
                var tela = curso.Modulos[m].Telas[t];
                if (JsonNode.Parse(tela.ConteudoJson)?["visual"] is not { } visual)
                {
                    continue;
                }

                cenas.Add(new JsonObject
                {
                    ["curso"] = curso.Id,
                    ["modulo"] = m + 1,
                    ["tela"] = t + 1,
                    ["titulo"] = tela.Titulo,
                    ["visual"] = visual.DeepClone(),
                });
            }
        }
    }

    var arquivo = r.GetValue(saidaVisuais)!;
    arquivo.Directory?.Create();
    await File.WriteAllTextAsync(arquivo.FullName, cenas.ToJsonString(), ct);
    Console.WriteLine($"{cenas.Count} cena(s) de {leitura.Pacote.Cursos.Count} curso(s) em {arquivo.FullName}");
    return 0;
});

var raiz = new RootCommand("Conteúdo como código: validar e exportar os cursos e trilhas") { validar, exportar, exportarVisuais };
return await raiz.Parse(args).InvokeAsync();

static int Relatar(PacoteConteudo pacote, List<Problema> problemas)
{
    foreach (var p in problemas.OrderByDescending(p => p.Erro).ThenBy(p => p.Arquivo, StringComparer.Ordinal))
    {
        (p.Erro ? Console.Error : Console.Out).WriteLine(p);
    }

    var erros = problemas.Count(p => p.Erro);
    Console.WriteLine($"{pacote.Academias.Count} academia(s), {pacote.Trilhas.Count} trilha(s), {pacote.Cursos.Count} curso(s) válido(s), {pacote.Cursos.Sum(c => c.TotalTelas)} tela(s).");
    Console.WriteLine(erros == 0 ? $"OK ({problemas.Count} aviso(s))." : $"{erros} erro(s). Corrija antes de publicar.");
    return erros == 0 ? 0 : 1;
}

static async Task<List<Problema>> VerificarVideosAsync(DirectoryInfo pasta, CancellationToken ct)
{
    var problemas = new List<Problema>();
    using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
    http.DefaultRequestHeaders.UserAgent.ParseAdd("td-conteudo/1.0");
    var cursos = new DirectoryInfo(Path.Combine(pasta.FullName, "cursos"));
    if (!cursos.Exists)
    {
        return problemas;
    }

    foreach (var md in cursos.EnumerateFiles("*.md", SearchOption.AllDirectories))
    {
        foreach (var linha in await File.ReadAllLinesAsync(md.FullName, ct))
        {
            var t = linha.Trim();
            if (!t.StartsWith("url:", StringComparison.Ordinal))
            {
                continue;
            }

            var url = t["url:".Length..].Trim().Trim('"', '\'');
            if (Videos.Interpretar(url) is not { } video)
            {
                continue;
            }

            var arquivo = Path.GetRelativePath(pasta.FullName, md.FullName).Replace('\\', '/');
            try
            {
                using var resp = await http.GetAsync(Videos.UrlOEmbed(video), ct);
                if (resp.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.BadRequest)
                {
                    problemas.Add(new Problema(arquivo, $"Vídeo não encontrado: {url}"));
                }
            }
            catch (HttpRequestException ex)
            {
                problemas.Add(new Problema(arquivo, $"Não foi possível conferir o vídeo {url}: {ex.Message}", Erro: false));
            }
        }
    }

    return problemas;
}

/// <summary>
/// Grava o pacote validado no formato que a API local do site (web/src/app/core/local/) lê:
///   catalogo.json         academias, trilhas, competências e o resumo de cada curso
///   cursos/&lt;id&gt;.json      telas (conteúdo público + gabarito), prova e versão do curso
///   midia/&lt;hash&gt;.&lt;ext&gt;   imagens e PDFs, pelo hash do conteúdo
/// </summary>
internal static class Exportador
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = false };

    public static async Task GravarAsync(PacoteConteudo pacote, DirectoryInfo saida, CancellationToken ct)
    {
        var pastaCursos = Directory.CreateDirectory(Path.Combine(saida.FullName, "cursos"));
        var pastaMidia = Directory.CreateDirectory(Path.Combine(saida.FullName, "midia"));

        // Arquivos de cursos que saíram do repositório não ficam para trás.
        foreach (var velho in pastaCursos.EnumerateFiles("*.json"))
        {
            if (!pacote.Cursos.Any(c => $"{c.Id}.json" == velho.Name))
            {
                velho.Delete();
            }
        }

        var resumoCursos = new JsonArray();
        foreach (var curso in pacote.Cursos)
        {
            var nomes = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var m in curso.Midias)
            {
                var nome = m.Hash + Path.GetExtension(m.Caminho).ToLowerInvariant();
                nomes[m.Hash] = nome;
                var arquivo = Path.Combine(pastaMidia.FullName, nome);
                if (!File.Exists(arquivo))
                {
                    await File.WriteAllBytesAsync(arquivo, m.Bytes, ct);
                }
            }

            string TrocarMidias(string json)
            {
                foreach (var (hash, nome) in nomes)
                {
                    json = json.Replace($"\"{hash}\"", $"\"{nome}\"", StringComparison.Ordinal);
                }

                return json;
            }

            var modulos = new JsonArray();
            foreach (var mod in curso.Modulos)
            {
                var telas = new JsonArray();
                foreach (var t in mod.Telas)
                {
                    telas.Add(new JsonObject
                    {
                        ["tipo"] = Tipo(t.Tipo),
                        ["titulo"] = t.Titulo,
                        ["conteudo"] = JsonNode.Parse(TrocarMidias(t.ConteudoJson)),
                        ["gabarito"] = t.GabaritoJson is null ? null : JsonNode.Parse(t.GabaritoJson),
                        ["minimoAssistido"] = t.MinimoAssistido,
                    });
                }

                modulos.Add(new JsonObject { ["titulo"] = mod.Titulo, ["telas"] = telas });
            }

            var completo = new JsonObject
            {
                ["id"] = curso.Id,
                ["versao"] = curso.Hash,
                ["regra"] = curso.Regra.ToString().ToLowerInvariant(),
                ["modulos"] = modulos,
                ["avaliacao"] = curso.AvaliacaoJson is null ? null : JsonNode.Parse(curso.AvaliacaoJson),
            };
            await File.WriteAllTextAsync(Path.Combine(pastaCursos.FullName, $"{curso.Id}.json"), completo.ToJsonString(Json), ct);

            resumoCursos.Add(new JsonObject
            {
                ["id"] = curso.Id,
                ["titulo"] = curso.Titulo,
                ["descricao"] = curso.Descricao,
                ["duracaoMinutos"] = curso.DuracaoMinutos,
                ["xp"] = curso.Xp,
                ["competencias"] = new JsonArray(curso.Competencias.Select(c => (JsonNode?)c).ToArray()),
                ["versao"] = curso.Hash,
                ["temProva"] = curso.AvaliacaoJson is not null,
                ["modulos"] = new JsonArray(curso.Modulos.Select(m => (JsonNode?)new JsonObject
                {
                    ["titulo"] = m.Titulo,
                    ["telas"] = m.Telas.Count,
                }).ToArray()),
            });
        }

        var catalogo = new JsonObject
        {
            ["academias"] = JsonSerializer.SerializeToNode(pacote.Academias, Json),
            ["trilhas"] = JsonSerializer.SerializeToNode(pacote.Trilhas.Select(t => new { t.Id, t.Titulo, t.Descricao, t.Academia, t.Cursos }), Json),
            ["competencias"] = JsonSerializer.SerializeToNode(pacote.Competencias, Json),
            ["cursos"] = resumoCursos,
        };
        await File.WriteAllTextAsync(Path.Combine(saida.FullName, "catalogo.json"), catalogo.ToJsonString(Json), ct);
    }

    private static string Tipo(Cursos.Conteudo.Compartilhado.TipoTela t) => t switch
    {
        Cursos.Conteudo.Compartilhado.TipoTela.Texto => "texto",
        Cursos.Conteudo.Compartilhado.TipoTela.Video => "video",
        Cursos.Conteudo.Compartilhado.TipoTela.Imagem => "imagem",
        Cursos.Conteudo.Compartilhado.TipoTela.Documento => "documento",
        Cursos.Conteudo.Compartilhado.TipoTela.Questao => "questao",
        Cursos.Conteudo.Compartilhado.TipoTela.Simulacao => "simulacao",
        _ => "atividade",
    };
}
