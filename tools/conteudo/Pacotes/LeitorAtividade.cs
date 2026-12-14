using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Cursos.Conteudo.Pacotes.Yaml;
using Cursos.Conteudo.Compartilhado;

namespace Cursos.Conteudo.Pacotes;

/// <summary>
/// Tela <c>tipo: atividade</c>: exercício corrigido no servidor, com dicas a cada erro e explicação no fim.
/// Gera a parte pública (vai para o navegador, sem gabarito: itens embaralhados com ids opacos) e o gabarito.
/// </summary>
internal static partial class LeitorAtividade
{
    public const int MaxDica = 500;
    public const int MaxExplicacao = 1500;

    public static readonly string[] Formatos = ["escolha", "verdadeiro-falso", "completar", "ordenar", "pares", "escrever", "achar-erro"];

    public static (JsonObject Publico, string Gabarito)? Ler(TelaYaml y, string onde, List<Problema> problemas)
    {
        var antes = problemas.Count(p => p.Erro);
        void Erro(string m) => problemas.Add(new Problema(onde, m));

        var formato = y.Formato ?? "";
        if (!Formatos.Contains(formato))
        {
            Erro($"formato inválido: \"{y.Formato}\". Use {string.Join(", ", Formatos)}.");
            return null;
        }

        var dicas = (y.Dicas ?? []).Select(d => d?.Trim() ?? "").ToList();
        if (dicas.Count is < 1 or > 3 || dicas.Any(d => d.Length is 0 or > MaxDica))
        {
            Erro($"Informe de 1 a 3 dicas (cada uma com até {MaxDica} caracteres), da mais sutil à mais direta. Elas aparecem uma a cada erro.");
        }

        var explicacao = y.Explicacao?.Trim() ?? "";
        if (explicacao.Length is 0 or > MaxExplicacao)
        {
            Erro($"explicacao é obrigatória (até {MaxExplicacao} caracteres): diga por que a resposta certa é a certa.");
        }

        // Campo de outro formato é erro: evita achar que um campo vale quando é ignorado.
        var usados = new Dictionary<string, bool>
        {
            ["alternativas"] = y.Alternativas is not null,
            ["resposta"] = y.Resposta is not null,
            ["respostas"] = y.Respostas is not null,
            ["codigo"] = y.Codigo is not null,
            ["lacunas"] = y.Lacunas is not null,
            ["itens"] = y.Itens is not null,
            ["pares"] = y.Pares is not null,
            ["linhaErrada"] = y.LinhaErrada is not null,
            ["esqueleto"] = y.Esqueleto is not null,
        };
        var permitidos = formato switch
        {
            "escolha" => new[] { "alternativas" },
            "verdadeiro-falso" => ["resposta"],
            "completar" => ["codigo", "lacunas"],
            "ordenar" => ["itens"],
            "pares" => ["pares"],
            "escrever" => ["respostas", "esqueleto"],
            _ => ["codigo", "linhaErrada"],
        };
        foreach (var campo in usados.Where(u => u.Value && !permitidos.Contains(u.Key)).Select(u => u.Key))
        {
            Erro($"{campo} não vale para o formato {formato} (use {string.Join(", ", permitidos)}).");
        }

        var semente = y.Titulo ?? "";
        var publico = new JsonObject { ["formato"] = formato, ["totalDicas"] = dicas.Count };
        if (!string.IsNullOrWhiteSpace(y.Linguagem))
        {
            publico["linguagem"] = y.Linguagem.Trim().ToLowerInvariant();
        }

        GabaritoAtividade? g = null;
        switch (formato)
        {
            case "escolha":
                g = Escolha(y, semente, publico, Erro, dicas, explicacao);
                break;

            case "verdadeiro-falso":
                if (y.Resposta is not ("verdadeiro" or "falso"))
                {
                    Erro("resposta deve ser verdadeiro ou falso.");
                    break;
                }

                var v = y.Resposta == "verdadeiro";
                g = new GabaritoAtividade(formato, dicas, explicacao, v ? "Verdadeiro" : "Falso", Verdadeiro: v);
                break;

            case "completar":
                g = Completar(y, publico, Erro, dicas, explicacao);
                break;

            case "ordenar":
                var itens = (y.Itens ?? []).Select(i => i?.Trim() ?? "").ToList();
                if (itens.Count is < 3 or > 8 || itens.Any(i => i.Length is 0 or > LeitorPacotes.MaxTextoAlternativa) || itens.Distinct(StringComparer.Ordinal).Count() != itens.Count)
                {
                    Erro("ordenar precisa de 3 a 8 itens diferentes em \"itens\", já na ordem certa.");
                    break;
                }

                var ids = itens.Select((_, i) => Id(semente, "o", i)).ToList();
                var embaralhados = Embaralhar(Enumerable.Range(0, itens.Count).ToList(), semente);
                publico["itens"] = new JsonArray(embaralhados.Select(i => (JsonNode)new JsonObject { ["id"] = ids[i], ["texto"] = itens[i] }).ToArray());
                g = new GabaritoAtividade(formato, dicas, explicacao, string.Join("\n", itens), Ordem: ids);
                break;

            case "pares":
                g = Pares(y, semente, publico, Erro, dicas, explicacao);
                break;

            case "escrever":
                var respostas = (y.Respostas ?? []).Select(r => r?.Trim() ?? "").Where(r => r.Length > 0).ToList();
                if (respostas.Count == 0)
                {
                    Erro("escrever precisa de ao menos uma resposta aceita em \"respostas\" (a primeira é a mostrada como solução).");
                    break;
                }

                if (!string.IsNullOrWhiteSpace(y.Esqueleto))
                {
                    publico["esqueleto"] = y.Esqueleto.TrimEnd();
                }

                g = new GabaritoAtividade(formato, dicas, explicacao, respostas[0], Respostas: respostas);
                break;

            case "achar-erro":
                var linhas = (y.Codigo ?? "").TrimEnd().Split('\n');
                if (linhas.Length < 3)
                {
                    Erro("achar-erro precisa de \"codigo\" com pelo menos 3 linhas (use | no YAML para várias linhas).");
                    break;
                }

                if (y.LinhaErrada is not { } le || le < 1 || le > linhas.Length)
                {
                    Erro($"linhaErrada deve ser o número de uma linha do código (1 a {linhas.Length}).");
                    break;
                }

                publico["linhas"] = new JsonArray(linhas.Select(l => (JsonNode)JsonValue.Create(l)!).ToArray());
                g = new GabaritoAtividade(formato, dicas, explicacao, $"Linha {le}: {linhas[le - 1].Trim()}", Linha: le);
                break;
        }

        // Resposta escrita num idioma (linguagem: en, es...): a correção ignora pontuação e o tipo de apóstrofo.
        if (g is not null && CorretorAtividade.EhIdioma(y.Linguagem))
        {
            g = g with { Idioma = true };
        }

        return g is null || problemas.Count(p => p.Erro) > antes ? null : (publico, g.Serializar());
    }

    private static GabaritoAtividade? Escolha(TelaYaml y, string semente, JsonObject publico, Action<string> erro, List<string> dicas, string explicacao)
    {
        var alts = y.Alternativas ?? [];
        if (alts.Count is < 2 or > 6 || alts.Count(a => a.Correta == true) != 1)
        {
            erro("escolha precisa de 2 a 6 alternativas, com exatamente uma correta: true.");
            return null;
        }

        if (alts.Any(a => string.IsNullOrWhiteSpace(a.Texto) || a.Texto.Length > LeitorPacotes.MaxTextoAlternativa))
        {
            erro($"Toda alternativa precisa de texto (até {LeitorPacotes.MaxTextoAlternativa} caracteres).");
            return null;
        }

        if (alts.Any(a => a.Explicacao is not null))
        {
            erro("Em atividade, a explicação é uma só (campo explicacao) e as pistas vão em dicas: tire explicacao das alternativas.");
            return null;
        }

        // Quem escreve tende a pôr a certa sempre na mesma posição: a ordem mostrada é embaralhada (fixa por tela).
        var ordem = Embaralhar(Enumerable.Range(0, alts.Count).ToList(), semente);
        var publicas = new JsonArray();
        string? correta = null;
        for (var n = 0; n < ordem.Count; n++)
        {
            var a = alts[ordem[n]];
            var id = ((char)('a' + n)).ToString();
            publicas.Add(new JsonObject { ["id"] = id, ["texto"] = a.Texto!.Trim() });
            if (a.Correta == true)
            {
                correta = id;
            }
        }

        publico["alternativas"] = publicas;
        return new GabaritoAtividade("escolha", dicas, explicacao, alts.Single(a => a.Correta == true).Texto!.Trim(), Correta: correta);
    }

    private static GabaritoAtividade? Completar(TelaYaml y, JsonObject publico, Action<string> erro, List<string> dicas, string explicacao)
    {
        var codigo = (y.Codigo ?? "").TrimEnd();
        var marcas = Lacuna().Matches(codigo);
        var lacunas = y.Lacunas ?? [];
        if (marcas.Count == 0 || marcas.Count > 6)
        {
            erro("completar precisa de \"codigo\" com 1 a 6 lacunas marcadas como {{1}}, {{2}}...");
            return null;
        }

        var numeros = marcas.Select(m => int.Parse(m.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture)).ToList();
        if (!numeros.SequenceEqual(Enumerable.Range(1, marcas.Count)))
        {
            erro("As lacunas devem aparecer em ordem, uma vez cada: {{1}}, depois {{2}}...");
            return null;
        }

        if (lacunas.Count != marcas.Count || lacunas.Any(l => l is null or { Count: 0 } || l.Any(string.IsNullOrWhiteSpace)))
        {
            erro($"\"lacunas\" precisa de uma lista de respostas aceitas para cada uma das {marcas.Count} lacunas (ex.: [[SELECT], [WHERE]]).");
            return null;
        }

        var partes = new JsonArray();
        var solucao = new StringBuilder();
        var pos = 0;
        foreach (Match m in marcas)
        {
            if (m.Index > pos)
            {
                partes.Add(new JsonObject { ["texto"] = codigo[pos..m.Index] });
                solucao.Append(codigo[pos..m.Index]);
            }

            var n = int.Parse(m.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture) - 1;
            partes.Add(new JsonObject { ["lacuna"] = n, ["tamanho"] = Math.Clamp(lacunas[n].Max(x => x.Length), 4, 40) });
            solucao.Append(lacunas[n][0]);
            pos = m.Index + m.Length;
        }

        if (pos < codigo.Length)
        {
            partes.Add(new JsonObject { ["texto"] = codigo[pos..] });
            solucao.Append(codigo[pos..]);
        }

        publico["partes"] = partes;
        return new GabaritoAtividade("completar", dicas, explicacao, solucao.ToString(), Lacunas: lacunas.Select(l => (IReadOnlyList<string>)l.Select(x => x.Trim()).ToList()).ToList());
    }

    private static GabaritoAtividade? Pares(TelaYaml y, string semente, JsonObject publico, Action<string> erro, List<string> dicas, string explicacao)
    {
        var pares = y.Pares ?? [];
        if (pares.Count is < 3 or > 6 || pares.Any(p => p is not { Count: 2 } || p.Any(string.IsNullOrWhiteSpace)))
        {
            erro("pares precisa de 3 a 6 pares no formato [esquerda, direita].");
            return null;
        }

        if (pares.Select(p => p[0].Trim()).Distinct(StringComparer.Ordinal).Count() != pares.Count
            || pares.Select(p => p[1].Trim()).Distinct(StringComparer.Ordinal).Count() != pares.Count)
        {
            erro("Os itens de cada lado dos pares precisam ser diferentes entre si.");
            return null;
        }

        var esquerda = new JsonArray();
        var direita = new JsonArray();
        var gabarito = new Dictionary<string, string>(StringComparer.Ordinal);
        for (var i = 0; i < pares.Count; i++)
        {
            var e = Id(semente, "e", i);
            var d = Id(semente, "d", i);
            esquerda.Add(new JsonObject { ["id"] = e, ["texto"] = pares[i][0].Trim() });
            gabarito[e] = d;
        }

        foreach (var i in Embaralhar(Enumerable.Range(0, pares.Count).ToList(), semente))
        {
            direita.Add(new JsonObject { ["id"] = Id(semente, "d", i), ["texto"] = pares[i][1].Trim() });
        }

        publico["esquerda"] = esquerda;
        publico["direita"] = direita;
        return new GabaritoAtividade("pares", dicas, explicacao, string.Join("\n", pares.Select(p => $"{p[0].Trim()} → {p[1].Trim()}")), Pares: gabarito);
    }

    /// <summary>Id opaco e estável (o navegador não consegue deduzir a ordem certa pelos ids).</summary>
    private static string Id(string semente, string lado, int indice) =>
        lado + Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{semente}|{lado}|{indice}")))[..8];

    /// <summary>Embaralha de forma estável (mesma tela, mesma ordem) e nunca devolve a ordem original.</summary>
    internal static List<int> Embaralhar(List<int> itens, string semente)
    {
        // Não é segurança (o gabarito nunca sai do servidor): só uma ordem fixa por tela, derivada do título.
        var saida = itens.ToList();
        var passo = 0;
        int Proximo(int limite) =>
            (int)(BitConverter.ToUInt32(SHA256.HashData(Encoding.UTF8.GetBytes($"{semente}|{passo++}")), 0) % (uint)limite);
        for (var tentativa = 0; tentativa < 10; tentativa++)
        {
            for (var i = saida.Count - 1; i > 0; i--)
            {
                var j = Proximo(i + 1);
                (saida[i], saida[j]) = (saida[j], saida[i]);
            }

            if (!saida.SequenceEqual(itens))
            {
                return saida;
            }
        }

        // Muito improvável: gira uma posição.
        return [.. itens.Skip(1), itens[0]];
    }

    [GeneratedRegex(@"\{\{(\d+)\}\}")]
    private static partial Regex Lacuna();
}
