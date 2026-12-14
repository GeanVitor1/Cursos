using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Cursos.Conteudo.Compartilhado;

namespace Cursos.Conteudo.Pacotes;

/// <summary>
/// Padrão mínimo de qualidade de todo curso (conteudo/CLAUDE.md, "Padrão de qualidade"). Não é estilo: curso que
/// não passa aqui não é publicado. A ideia é a de uma aula boa: cada lição diz o que a pessoa vai conseguir fazer,
/// explica um pouco, faz praticar logo em seguida (de jeitos diferentes), mostra a situação real de trabalho e
/// termina com a pessoa fazendo, não lendo. Cada curso termina com uma prova.
/// </summary>
internal static partial class PortaoQualidade
{
    /// <summary>Telas de conteúdo seguidas, no máximo, antes de a pessoa praticar.</summary>
    public const int MaxConteudoSeguido = 2;

    public const int MinExerciciosPorLicao = 4;
    public const int MinFormatosPorLicao = 2;
    public const int MinFormatosPorCurso = 3;

    /// <summary>Palavras de texto corrido por tela (código e tabelas não contam): tela longa vira leitura, não aula.</summary>
    public const int MaxPalavrasPorTela = 220;

    /// <summary>
    /// Ensinar demonstrando: pelo menos metade das telas de conteúdo de cada lição é uma experiência visual
    /// (<c>visual:</c>), e a lição tem no mínimo este número delas.
    /// </summary>
    public const int MinVisuaisPorLicao = 3;

    /// <summary>
    /// Numa tela visual, a cena mostra e o texto de fora de <c>:::leitura</c> explica (aparece nos dois modos): no máximo
    /// estas palavras. Dentro de <c>:::leitura</c> fica só a descrição do que a cena mostra.
    /// </summary>
    public const int MaxPalavrasTelaVisual = 160;

    /// <summary>Caixas que explicam: ficam fora de <c>:::leitura</c>, para aparecer também no modo visual.</summary>
    public static readonly string[] CaixasDeExplicacao = ["conceito", "destaque", "nota", "dica", "atencao", "erro-comum", "vida-real", "retoma", "objetivos"];

    public static void Verificar(
        string arquivoCurso,
        IReadOnlyList<(string Arquivo, ModuloPacote Modulo)> licoes,
        int duracaoMinutos,
        bool temProva,
        List<Problema> problemas)
    {
        void Erro(string onde, string m) => problemas.Add(new Problema(onde, "[qualidade] " + m));

        if (!temProva)
        {
            Erro(arquivoCurso, "Todo curso termina com uma prova: crie avaliacao.yaml (é ela que libera o próximo nível da trilha).");
        }

        var formatosCurso = new HashSet<string>(StringComparer.Ordinal);
        var totalTelas = 0;
        foreach (var (arquivo, modulo) in licoes)
        {
            var telas = modulo.Telas;
            totalTelas += telas.Count;
            if (telas.Count == 0)
            {
                continue;
            }

            var info = telas.Select(Ler).ToList();

            if (info[0].Caixas.FirstOrDefault() != "objetivos" || telas[0].Tipo != TipoTela.Texto)
            {
                Erro(arquivo, "A lição começa com uma tela de texto cujo primeiro bloco é \":::objetivos\": o que a pessoa vai conseguir fazer ao final.");
            }

            if (!info.Any(i => i.Caixas.Contains("vida-real")))
            {
                Erro(arquivo, "A lição precisa de ao menos uma caixa \":::vida-real Título\": a situação concreta de trabalho em que isso aparece.");
            }

            var seguidas = 0;
            for (var n = 0; n < telas.Count; n++)
            {
                if (info[n].Formato is null)
                {
                    seguidas++;
                    if (seguidas == MaxConteudoSeguido + 1)
                    {
                        Erro($"{arquivo} (tela {n + 1}: {telas[n].Titulo})", $"Mais de {MaxConteudoSeguido} telas de conteúdo seguidas: ponha um exercício antes (a pessoa aprende praticando, não lendo).");
                    }
                }
                else
                {
                    seguidas = 0;
                }

                if (info[n].Palavras > MaxPalavrasPorTela)
                {
                    Erro($"{arquivo} (tela {n + 1}: {telas[n].Titulo})", $"Tela com {info[n].Palavras} palavras (máximo {MaxPalavrasPorTela}). Divida em duas: uma ideia por tela.");
                }
            }

            var conteudo = Enumerable.Range(0, telas.Count).Where(n => telas[n].Tipo == TipoTela.Texto).Select(n => info[n]).ToList();
            var visuais = info.Count(i => i.Visual);
            var conteudoVisual = conteudo.Count(i => i.Visual);
            if (visuais < MinVisuaisPorLicao || conteudoVisual * 2 < conteudo.Count)
            {
                Erro(arquivo, $"A lição tem {visuais} telas visuais ({conteudoVisual} de {conteudo.Count} telas de conteúdo). Mínimo: {MinVisuaisPorLicao}, e metade das telas de conteúdo. "
                    + "Ensine demonstrando: a cena, a animação ou o simulador (visual:) mostra, e o texto ao lado explica (conteudo/CLAUDE.md).");
            }

            for (var n = 0; n < telas.Count; n++)
            {
                if (info[n].Visual && info[n].PalavrasForaLeitura > MaxPalavrasTelaVisual)
                {
                    Erro($"{arquivo} (tela {n + 1}: {telas[n].Titulo})", $"Tela visual com {info[n].PalavrasForaLeitura} palavras fora de :::leitura (máximo {MaxPalavrasTelaVisual}). Explique o essencial ao lado da cena; o resto vira outra tela.");
                }
                else if (!info[n].Visual && info[n].Caixas.Contains("leitura"))
                {
                    Erro($"{arquivo} (tela {n + 1}: {telas[n].Titulo})", ":::leitura só existe em tela com visual: (é o texto que substitui a cena no modo leitura).");
                }

                foreach (var caixa in info[n].CaixasNaLeitura)
                {
                    Erro($"{arquivo} (tela {n + 1}: {telas[n].Titulo})", $":::{caixa} está dentro de :::leitura e some no modo visual. A explicação aparece nos dois modos: tire a caixa de dentro da leitura (conteudo/CLAUDE.md).");
                }
            }

            var exercicios = info.Where(i => i.Formato is not null).ToList();
            if (exercicios.Count < MinExerciciosPorLicao)
            {
                Erro(arquivo, $"A lição tem {exercicios.Count} exercícios; o mínimo é {MinExerciciosPorLicao}.");
            }

            var formatos = exercicios.Select(e => e.Formato!).ToHashSet(StringComparer.Ordinal);
            formatosCurso.UnionWith(formatos);
            if (formatos.Count < MinFormatosPorLicao)
            {
                Erro(arquivo, $"Use ao menos {MinFormatosPorLicao} formatos de exercício na lição (escolha, verdadeiro-falso, completar, ordenar, pares, escrever, achar-erro).");
            }

            if (info[^1].Formato is null)
            {
                Erro(arquivo, "A lição termina com um exercício (de preferência escrever ou completar): a pessoa sai fazendo, não lendo.");
            }
        }

        if (formatosCurso.Count < MinFormatosPorCurso && licoes.Count > 0)
        {
            Erro(arquivoCurso, $"O curso usa {formatosCurso.Count} formatos de exercício; o mínimo é {MinFormatosPorCurso}.");
        }

        // Cerca de 1 minuto por tela de texto e 1 a 3 por exercício: duração fora disso engana quem planeja o estudo.
        if (totalTelas > 0 && (duracaoMinutos < totalTelas || duracaoMinutos > totalTelas * 4))
        {
            Erro(arquivoCurso, $"duracaoMinutos ({duracaoMinutos}) não condiz com as {totalTelas} telas: use entre {totalTelas} e {totalTelas * 4}.");
        }
    }

    private sealed record InfoTela(string? Formato, List<string> Caixas, int Palavras, bool Visual, int PalavrasForaLeitura, List<string> CaixasNaLeitura);

    private static InfoTela Ler(TelaPacote t)
    {
        var json = JsonNode.Parse(t.ConteudoJson)!.AsObject();
        var formato = t.Tipo switch
        {
            TipoTela.Questao => "escolha",
            TipoTela.Simulacao => "simulacao",
            TipoTela.Atividade => json["atividade"]?["formato"]?.GetValue<string>() ?? "?",
            _ => null,
        };
        var caixas = new List<string>();
        var palavras = 0;
        var foraLeitura = 0;
        var naLeitura = new List<string>();
        foreach (var b in json["blocos"]?.AsArray() ?? [])
        {
            var antes = palavras;
            Contar(b!.AsObject(), caixas, ref palavras);
            if (b["estilo"]?.GetValue<string>() != "leitura")
            {
                foraLeitura += palavras - antes;
            }
            else
            {
                naLeitura.AddRange((b["blocos"]?.AsArray() ?? []).Select(f => f?["tipo"]?.GetValue<string>() == "caixa" ? f["estilo"]?.GetValue<string>() : null)
                    .OfType<string>().Where(e => CaixasDeExplicacao.Contains(e)));
            }
        }

        return new InfoTela(formato, caixas, palavras, json["visual"] is not null, foraLeitura, naLeitura);
    }

    private static void Contar(JsonObject b, List<string> caixas, ref int palavras)
    {
        switch (b["tipo"]?.GetValue<string>())
        {
            case "caixa":
                caixas.Add(b["estilo"]!.GetValue<string>());
                foreach (var f in b["blocos"]!.AsArray())
                {
                    Contar(f!.AsObject(), caixas, ref palavras);
                }

                break;
            case "paragrafo" or "citacao" or "titulo":
                palavras += Palavras(b["trechos"]);
                break;
            case "lista":
                foreach (var i in b["itens"]!.AsArray())
                {
                    palavras += Palavras(i!["trechos"]);
                }

                break;
        }
    }

    private static int Palavras(JsonNode? trechos) =>
        trechos?.AsArray().Sum(t => t?["codigo"] is null ? Separador().Split(t!["texto"]!.GetValue<string>()).Count(p => p.Length > 0) : 1) ?? 0;

    [GeneratedRegex(@"\s+")]
    private static partial Regex Separador();
}
