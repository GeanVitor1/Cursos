using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Cursos.Conteudo.Compartilhado;

/// <summary>
/// Gabarito de uma tela de atividade (<c>tipo: atividade</c>), gravado na importação e lido só no servidor. O front
/// recebe a parte pública (alternativas, itens embaralhados, código com lacunas) e manda a resposta para correção.
/// </summary>
/// <remarks>
/// Formatos e o que a pessoa responde:
/// <list type="bullet">
/// <item><c>escolha</c>: id da alternativa ("a", "b"...).</item>
/// <item><c>verdadeiro-falso</c>: <c>true</c> ou <c>false</c>.</item>
/// <item><c>completar</c>: lista com o texto de cada lacuna, em ordem.</item>
/// <item><c>ordenar</c>: lista com os ids dos itens, na ordem que a pessoa montou.</item>
/// <item><c>pares</c>: objeto { idEsquerda: idDireita }.</item>
/// <item><c>escrever</c>: o texto digitado.</item>
/// <item><c>achar-erro</c>: número da linha (1 = primeira).</item>
/// </list>
/// </remarks>
public sealed record GabaritoAtividade(
    string Formato,
    IReadOnlyList<string> Dicas,
    string Explicacao,
    string Solucao,
    string? Correta = null,
    bool? Verdadeiro = null,
    IReadOnlyList<IReadOnlyList<string>>? Lacunas = null,
    IReadOnlyList<string>? Ordem = null,
    IReadOnlyDictionary<string, string>? Pares = null,
    IReadOnlyList<string>? Respostas = null,
    int? Linha = null,
    bool? Idioma = null)
{
    /// <summary>Erros até a plataforma mostrar a resposta (e liberar o "Continuar"): uma dica por erro, depois a solução.</summary>
    public int TentativasAteRevelar => Math.Max(Dicas.Count, 1) + 1;

    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public string Serializar() => JsonSerializer.Serialize(this, Json);

    public static GabaritoAtividade? Ler(string json) => JsonSerializer.Deserialize<GabaritoAtividade>(json, Json);
}

/// <summary>Correção das atividades. Pura: a mesma regra no importador (testa o gabarito) e no player.</summary>
public static partial class CorretorAtividade
{
    public const int MaxResposta = 4000;

    public static bool Corrigir(GabaritoAtividade g, JsonElement resposta)
    {
        try
        {
            return g.Formato switch
            {
                "escolha" => resposta.ValueKind == JsonValueKind.String && resposta.GetString() == g.Correta,
                "verdadeiro-falso" => resposta.ValueKind is JsonValueKind.True or JsonValueKind.False && resposta.GetBoolean() == g.Verdadeiro,
                "completar" => Lacunas(g, resposta),
                "ordenar" => resposta.ValueKind == JsonValueKind.Array && g.Ordem is { } o
                    && resposta.EnumerateArray().Select(e => e.GetString()).SequenceEqual(o),
                "pares" => Pares(g, resposta),
                "escrever" => resposta.ValueKind == JsonValueKind.String && Aceita(g.Respostas ?? [], resposta.GetString()!, g.Idioma == true),
                "achar-erro" => resposta.ValueKind == JsonValueKind.Number && resposta.TryGetInt32(out var l) && l == g.Linha,
                _ => false,
            };
        }
        catch (InvalidOperationException)
        {
            // Tipo de JSON diferente do esperado (ex.: número onde devia vir texto): resposta errada, não erro 500.
            return false;
        }
    }

    /// <summary>
    /// Compara código/texto sem se prender a detalhes que não mudam o sentido: maiúsculas, espaços, quebras de linha,
    /// espaço em volta de vírgula/parênteses/operadores e o ";" final. Entre aspas simples só os espaços são mantidos: maiúsculas
    /// não importam, como no SQL Server com a collation padrão ('Concluída' = 'concluída').
    /// </summary>
    public static string Normalizar(string texto)
    {
        var sb = new StringBuilder();
        var partes = texto.Trim().Split('\'');
        for (var i = 0; i < partes.Length; i++)
        {
            if (i > 0)
            {
                sb.Append('\'');
            }

            // Índices pares estão fora das aspas.
            sb.Append(i % 2 == 0 ? ForaDeAspas(partes[i]) : partes[i].ToLower(CultureInfo.InvariantCulture));
        }

        return sb.ToString().Trim().TrimEnd(';').Trim();
    }

    public static bool Aceita(IEnumerable<string> aceitas, string resposta, bool idioma = false)
    {
        if (resposta.Length > MaxResposta)
        {
            return false;
        }

        Func<string, string> norm = idioma ? NormalizarIdioma : Normalizar;
        var r = norm(resposta);
        return aceitas.Any(a => norm(a) == r);
    }

    /// <summary>Linguagens que são idiomas (texto falado, não código): a correção usa <see cref="NormalizarIdioma"/>.</summary>
    public static bool EhIdioma(string? linguagem) =>
        linguagem?.Trim().ToLowerInvariant() is "en" or "en-us" or "en-gb" or "ingles" or "inglês" or "es" or "espanhol" or "fr" or "de" or "it";

    /// <summary>
    /// Frase num idioma: maiúsculas, pontuação (. , ! ? ; : aspas), tipo de apóstrofo (’ do celular = ') e espaços extras
    /// não mudam o sentido. "I’m fine, thanks." = "i'm fine thanks".
    /// </summary>
    public static string NormalizarIdioma(string texto)
    {
        var t = texto.ToLower(CultureInfo.InvariantCulture)
            .Replace('\u2019', '\'').Replace('\u2018', '\'').Replace('`', '\'').Replace('\u00b4', '\'');
        t = SinaisIdioma().Replace(t, " ");
        return Espacos().Replace(t, " ").Trim();
    }

    [GeneratedRegex("[.,!?;:\"\u201c\u201d()]")]
    private static partial Regex SinaisIdioma();

    private static string ForaDeAspas(string s)
    {
        var t = Espacos().Replace(s.ToLower(CultureInfo.InvariantCulture), " ");
        return Operadores().Replace(t, "$1");
    }

    private static bool Lacunas(GabaritoAtividade g, JsonElement resposta)
    {
        if (resposta.ValueKind != JsonValueKind.Array || g.Lacunas is not { } lacunas)
        {
            return false;
        }

        var dadas = resposta.EnumerateArray().Select(e => e.GetString() ?? "").ToList();
        return dadas.Count == lacunas.Count && dadas.Select((d, i) => Aceita(lacunas[i], d, g.Idioma == true)).All(x => x);
    }

    private static bool Pares(GabaritoAtividade g, JsonElement resposta)
    {
        if (resposta.ValueKind != JsonValueKind.Object || g.Pares is not { } pares)
        {
            return false;
        }

        var dados = resposta.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetString(), StringComparer.Ordinal);
        return dados.Count == pares.Count && pares.All(p => dados.TryGetValue(p.Key, out var d) && d == p.Value);
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex Espacos();

    [GeneratedRegex(@"\s*([,()=<>+\-*/;.])\s*")]
    private static partial Regex Operadores();
}
