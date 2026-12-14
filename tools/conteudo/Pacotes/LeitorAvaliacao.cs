using System.Text.Json.Nodes;
using Cursos.Conteudo.Pacotes.Yaml;

namespace Cursos.Conteudo.Pacotes;

/// <summary>
/// Lê e valida <c>avaliacao.yaml</c> (PLANO-TECNICO 2.9): banco de questões maior que a prova, sorteio, embaralhamento
/// e tópicos para revisar. O resultado (com gabarito) fica na versão do curso e nunca vai inteiro para o navegador.
/// </summary>
/// <remarks>
/// Formato gravado:
/// <code>
/// { "titulo", "notaMinima", "questoesPorTentativa", "embaralharQuestoes", "embaralharAlternativas",
///   "topicos": [ { "id", "titulo", "tela" } ],
///   "questoes": [ { "id", "topico", "enunciado": [blocos], "alternativas": [ { "id", "texto", "correta" } ] } ] }
/// </code>
/// </remarks>
internal static class LeitorAvaliacao
{
    public const int MaxQuestoes = 200;

    /// <param name="primeiraTelaDoModulo">Arquivo do módulo → número da primeira tela dele no curso.</param>
    public static string? Ler(
        AvaliacaoYaml a,
        string arquivo,
        IReadOnlyDictionary<string, int> primeiraTelaDoModulo,
        Func<string, MidiaPacote?> resolverMidia,
        List<Problema> problemas)
    {
        var antes = problemas.Count(p => p.Erro);
        void Erro(string msg, string? onde = null) => problemas.Add(new Problema(onde ?? arquivo, msg));

        if (a.Titulo is { Length: > LeitorPacotes.MaxTitulo })
        {
            Erro($"titulo com mais de {LeitorPacotes.MaxTitulo} caracteres.");
        }

        if (a.NotaMinima is not (>= 1 and <= 100))
        {
            Erro("notaMinima é obrigatória (1 a 100, porcentagem de acertos).");
        }

        var topicos = new JsonArray();
        var idsTopicos = new HashSet<string>(StringComparer.Ordinal);
        if (a.Topicos is null or { Count: 0 })
        {
            Erro("Informe os tópicos em \"topicos\" (id, titulo e o módulo a revisar).");
        }

        foreach (var t in a.Topicos ?? [])
        {
            var onde = $"{arquivo} (tópico {t.Id})";
            if (t.Id is null || !LeitorPacotesIds.Valido(t.Id) || !idsTopicos.Add(t.Id))
            {
                Erro($"Tópico com id inválido ou repetido: \"{t.Id}\".", onde);
                continue;
            }

            if (string.IsNullOrWhiteSpace(t.Titulo) || t.Titulo.Length > LeitorPacotes.MaxTitulo)
            {
                Erro("titulo do tópico é obrigatório.", onde);
            }

            int? tela = null;
            if (t.Modulo is not null)
            {
                if (primeiraTelaDoModulo.TryGetValue(t.Modulo, out var n))
                {
                    tela = n;
                }
                else
                {
                    Erro($"Módulo \"{t.Modulo}\" não está em curso.yaml.", onde);
                }
            }

            topicos.Add(new JsonObject { ["id"] = t.Id, ["titulo"] = t.Titulo?.Trim(), ["tela"] = tela });
        }

        var questoes = new JsonArray();
        var idsQuestoes = new HashSet<string>(StringComparer.Ordinal);
        var lista = a.Questoes ?? [];
        if (lista.Count == 0)
        {
            Erro("Informe o banco de questões em \"questoes\".");
        }

        if (lista.Count > MaxQuestoes)
        {
            Erro($"No máximo {MaxQuestoes} questões no banco.");
        }

        foreach (var q in lista)
        {
            var onde = $"{arquivo} (questão {q.Id})";
            if (q.Id is null || !LeitorPacotesIds.Valido(q.Id) || !idsQuestoes.Add(q.Id))
            {
                Erro($"Questão com id inválido ou repetido: \"{q.Id}\". O id é estável: não mude depois de publicado (alimenta o Raio-X).", onde);
                continue;
            }

            if (q.Topico is null || !idsTopicos.Contains(q.Topico))
            {
                Erro($"topico \"{q.Topico}\" não existe em \"topicos\".", onde);
            }

            if (string.IsNullOrWhiteSpace(q.Enunciado))
            {
                Erro("enunciado é obrigatório.", onde);
            }

            var blocos = new ConversorMarkdown(onde, resolverMidia, problemas).Converter(q.Enunciado ?? "", 1);
            var alternativas = new JsonArray();
            var alts = q.Alternativas ?? [];
            if (alts.Count is < 2 or > 6)
            {
                Erro("A questão precisa de 2 a 6 alternativas.", onde);
            }

            if (alts.Count(x => x.Correta == true) != 1)
            {
                Erro("Na prova, marque exatamente uma alternativa com correta: true.", onde);
            }

            for (var n = 0; n < alts.Count; n++)
            {
                var alt = alts[n];
                var id = ((char)('a' + n)).ToString();
                if (string.IsNullOrWhiteSpace(alt.Texto) || alt.Texto.Length > LeitorPacotes.MaxTextoAlternativa)
                {
                    Erro($"Alternativa {id}: texto obrigatório, até {LeitorPacotes.MaxTextoAlternativa} caracteres.", onde);
                }

                if (alt.Explicacao is not null)
                {
                    // Na prova não há explicação por alternativa: revelaria o gabarito. Quem errou recebe os tópicos.
                    Erro($"Alternativa {id}: a prova não mostra explicações (revelariam o gabarito). Remova explicacao.", onde);
                }

                alternativas.Add(new JsonObject { ["id"] = id, ["texto"] = alt.Texto?.Trim(), ["correta"] = alt.Correta == true });
            }

            questoes.Add(new JsonObject { ["id"] = q.Id, ["topico"] = q.Topico, ["enunciado"] = blocos, ["alternativas"] = alternativas });
        }

        var porTentativa = a.QuestoesPorTentativa ?? lista.Count;
        if (porTentativa < 1 || porTentativa > lista.Count)
        {
            Erro($"questoesPorTentativa deve ficar entre 1 e o tamanho do banco ({lista.Count}).");
        }
        else if (porTentativa == lista.Count && lista.Count > 0)
        {
            problemas.Add(new Problema(arquivo, "O banco tem o mesmo número de questões da prova: toda tentativa terá as mesmas questões. Recomendado: banco com pelo menos o dobro.", Erro: false));
        }

        foreach (var semQuestao in idsTopicos.Where(t => lista.All(q => q.Topico != t)))
        {
            problemas.Add(new Problema(arquivo, $"Tópico \"{semQuestao}\" sem nenhuma questão.", Erro: false));
        }

        if (problemas.Count(p => p.Erro) > antes)
        {
            return null;
        }

        return new JsonObject
        {
            ["titulo"] = string.IsNullOrWhiteSpace(a.Titulo) ? "Prova" : a.Titulo.Trim(),
            ["notaMinima"] = a.NotaMinima,
            ["questoesPorTentativa"] = porTentativa,
            ["embaralharQuestoes"] = a.EmbaralharQuestoes ?? true,
            ["embaralharAlternativas"] = a.EmbaralharAlternativas ?? true,
            ["topicos"] = topicos,
            ["questoes"] = questoes,
        }.ToJsonString();
    }
}

/// <summary>Regra única de ids do pacote (minúsculas, números e hífen).</summary>
internal static partial class LeitorPacotesIds
{
    public static bool Valido(string id) => id.Length <= 80 && Regex().IsMatch(id);

    [System.Text.RegularExpressions.GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial System.Text.RegularExpressions.Regex Regex();
}
