using System.Globalization;
using System.Text.Json.Nodes;
using YamlDotNet.Core;
using YamlDotNet.RepresentationModel;

namespace Cursos.Conteudo.Pacotes;

/// <summary>
/// Experiências visuais das telas ("Ensinar demonstrando", conteudo/CLAUDE.md). Uma tela traz no cabeçalho
/// <c>visual:</c> com o nome do <c>componente</c> e os dados dele; o front (web/src/app/features/visuais) desenha a
/// cena, a animação ou o simulador. O corpo Markdown da tela é o modo leitura.
/// <para>
/// O conteúdo nunca traz HTML nem SVG: o que é desenhado vive no front, versionado e revisado como código. Assunto
/// novo que pede uma cena nova ganha um componente novo (front + entrada aqui + teste), nunca texto no lugar.
/// </para>
/// </summary>
internal static class Visuais
{
    /// <summary>Tamanho máximo dos dados de uma cena (JSON): cena grande demais vira configuração, não aula.</summary>
    public const int MaxBytes = 48 * 1024;

    /// <summary>
    /// Componentes que o front sabe desenhar → chaves obrigatórias nos dados. Precisa bater com o registro do front
    /// (web/src/app/features/visuais/registro.ts); o teste VisuaisTests confere.
    /// </summary>
    public static readonly IReadOnlyDictionary<string, string[]> Componentes = new Dictionary<string, string[]>(StringComparer.Ordinal)
    {
        // Gerais (qualquer assunto)
        ["fluxo"] = ["nos", "passos"],
        ["execucao"] = ["codigo", "passos"],

        // Banco de dados e SQL (banco de exemplo: docs/conteudo/banco-exemplo-sql.md)
        ["sql-servidor"] = [],
        ["sql-tabela"] = ["tabela"],
        ["sql-consulta"] = ["consulta"],
        ["sql-relacoes"] = ["tabelas"],
        ["sql-indice"] = [],
        ["sql-transacao"] = ["passos"],
        ["sql-plano"] = ["planos"],
        ["sql-injecao"] = [],
        ["planilha-conflito"] = [],

        // Segurança da informação
        ["caixa-email"] = ["emails"],
        ["conversa-celular"] = ["mensagens"],
        ["forca-senha"] = [],
        ["autenticador"] = [],
        ["cofre-senhas"] = [],
        ["leitor-dominio"] = ["enderecos"],

        // Indústria e inspeção
        ["solda"] = ["juntas"],
        ["bancada"] = [],
        ["monitor-padroes"] = [],
        ["placa-mapa"] = [],
        ["caminho-peca"] = ["passos"],
        ["registro-nc"] = [],
        ["refusao"] = [],

        // Redes e web
        ["rede-conversa"] = ["aparelhos", "passos"],
        ["rede-aparelhos"] = [],
        ["rede-portas"] = [],
        ["rede-pacotes"] = [],
        ["rede-medidas"] = [],
        ["rede-tipos"] = [],
        ["rede-camadas"] = [],
        ["rede-ip"] = [],
        ["rede-subredes"] = [],
        ["rede-nat"] = [],
        ["rede-transporte"] = [],
        ["rede-terminal"] = [],
        ["rede-dns"] = [],
        ["rede-http"] = [],
        ["rede-api"] = [],
        ["rede-certificado"] = [],
        ["rede-iis"] = [],
        ["rede-switch"] = [],
        ["rede-rotas"] = [],
        ["rede-wifi"] = [],
        ["rede-monitor"] = [],
        ["rede-diagnostico"] = [],
        ["rede-nuvem"] = [],
        ["rede-automacao"] = [],
        ["rede-firewall"] = [],
        ["rede-captura"] = [],
        ["rede-qos"] = [],

        // Idiomas
        ["idioma-vocab"] = ["palavras"],
        ["idioma-dialogo"] = ["falas"],
        ["idioma-montar"] = ["frases"],
    };

    /// <summary>Telas que aceitam <c>visual:</c>. Exercícios usam a cena como contexto do enunciado.</summary>
    public static bool AceitaVisual(Cursos.Conteudo.Compartilhado.TipoTela tipo) =>
        tipo is Cursos.Conteudo.Compartilhado.TipoTela.Texto or Cursos.Conteudo.Compartilhado.TipoTela.Atividade or Cursos.Conteudo.Compartilhado.TipoTela.Questao;

    /// <summary>Lê a chave <c>visual</c> do cabeçalho preservando os tipos (número, booleano, texto entre aspas).</summary>
    public static JsonObject? Ler(string cabecalho, string onde, List<Problema> problemas)
    {
        YamlNode? no;
        try
        {
            var ys = new YamlStream();
            ys.Load(new StringReader(cabecalho));
            if (ys.Documents.Count == 0 || ys.Documents[0].RootNode is not YamlMappingNode raiz
                || !raiz.Children.TryGetValue(new YamlScalarNode("visual"), out no))
            {
                return null;
            }
        }
        catch (YamlException ex)
        {
            problemas.Add(new Problema(onde, "visual inválido: " + ex.Message));
            return null;
        }

        if (Converter(no) is not JsonObject visual)
        {
            problemas.Add(new Problema(onde, "visual deve ser um objeto com \"componente\" e os dados da cena."));
            return null;
        }

        var nome = visual["componente"] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
        if (nome is null || !Componentes.TryGetValue(nome, out var obrigatorias))
        {
            problemas.Add(new Problema(onde, $"visual.componente \"{nome}\" não existe. Use um de: {string.Join(", ", Componentes.Keys)}. "
                + "Se o assunto pede outra cena, crie o componente (web/src/app/features/visuais) e registre-o em Visuais.cs."));
            return null;
        }

        foreach (var chave in obrigatorias.Where(c => visual[c] is null))
        {
            problemas.Add(new Problema(onde, $"visual \"{nome}\": falta \"{chave}\"."));
        }

        if (visual.ToJsonString().Length > MaxBytes)
        {
            problemas.Add(new Problema(onde, $"visual \"{nome}\": dados com mais de {MaxBytes / 1024} KB. Divida a cena em mais telas."));
        }

        return visual;
    }

    private static JsonNode? Converter(YamlNode no) => no switch
    {
        YamlMappingNode m => new JsonObject(m.Children.Select(kv =>
            KeyValuePair.Create(((YamlScalarNode)kv.Key).Value ?? "", Converter(kv.Value)))),
        YamlSequenceNode s => new JsonArray(s.Children.Select(Converter).ToArray()),
        YamlScalarNode e => Escalar(e),
        _ => null,
    };

    private static JsonValue? Escalar(YamlScalarNode e)
    {
        var t = e.Value ?? "";
        if (e.Style is not ScalarStyle.Plain)
        {
            return JsonValue.Create(t);
        }

        return t switch
        {
            "true" => JsonValue.Create(true),
            "false" => JsonValue.Create(false),
            "null" or "~" or "" => null,
            _ when long.TryParse(t, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var l) && !(t.Length > 1 && t.TrimStart('-')[0] == '0') => JsonValue.Create(l),
            _ when decimal.TryParse(t, NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var d) && t.Contains('.', StringComparison.Ordinal) => JsonValue.Create(d),
            _ => JsonValue.Create(t),
        };
    }
}
