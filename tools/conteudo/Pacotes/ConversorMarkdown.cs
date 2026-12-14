using System.Text;
using System.Text.Json.Nodes;
using Markdig;
using Markdig.Extensions.CustomContainers;
using Markdig.Extensions.Tables;
using Markdig.Syntax;
using Markdig.Syntax.Inlines;

namespace Cursos.Conteudo.Pacotes;

/// <summary>
/// Converte o Markdown de uma tela em blocos JSON que o Angular desenha com templates próprios. O front nunca
/// recebe HTML (sem <c>innerHTML</c>, PLANO-TECNICO 3.8): HTML bruto no Markdown é erro de validação, links só
/// <c>https</c> e imagens só da pasta <c>midia/</c> do próprio curso.
/// </summary>
/// <remarks>
/// Formato dos blocos:
/// <code>
/// { "tipo": "paragrafo", "trechos": [ { "texto": "...", "negrito": true, "italico": true, "codigo": true, "link": "https://..." } ] }
/// { "tipo": "titulo", "nivel": 2, "trechos": [...] }          (# vira nível 2; a tela já tem título)
/// { "tipo": "lista", "ordenada": false, "itens": [ { "nivel": 0, "trechos": [...] } ] }
/// { "tipo": "citacao", "trechos": [...] }
/// { "tipo": "codigo", "texto": "...", "linguagem": "sql" }        (linguagem: a do bloco cercado, se houver)
/// { "tipo": "caixa", "estilo": "conceito", "titulo": "SELECT", "blocos": [...] }   (:::estilo Título ... :::)
/// { "tipo": "tabela", "cabecalho": [ [trechos], ... ], "linhas": [ [ [trechos], ... ], ... ] }
/// { "tipo": "imagem", "midia": "&lt;hash&gt;", "alt": "..." }
/// </code>
/// </remarks>
internal sealed class ConversorMarkdown(string arquivo, Func<string, MidiaPacote?> resolverMidia, List<Problema> problemas)
{
    private static readonly MarkdownPipeline Pipeline = new MarkdownPipelineBuilder().UsePipeTables().UseCustomContainers().Build();

    public JsonArray Converter(string markdown, int linhaInicial)
    {
        var blocos = new JsonArray();
        var doc = Markdown.Parse(markdown, Pipeline);
        foreach (var bloco in doc)
        {
            ConverterBloco(bloco, blocos, linhaInicial);
        }

        return blocos;
    }

    private void ConverterBloco(Block bloco, JsonArray saida, int linhaInicial)
    {
        var linha = linhaInicial + bloco.Line;
        switch (bloco)
        {
            case HeadingBlock h:
                saida.Add(new JsonObject
                {
                    ["tipo"] = "titulo",
                    ["nivel"] = Math.Clamp(h.Level + 1, 2, 4),
                    ["trechos"] = Trechos(h.Inline, linha),
                });
                break;

            case ParagraphBlock p when ImagemSozinha(p) is { } img:
                saida.Add(Imagem(img, linha));
                break;

            case ParagraphBlock p:
                if (p.Inline is not null && TextoPlano(p.Inline).TrimStart().StartsWith('|'))
                {
                    Erro(linha, "Tabela mal formada: use uma linha de cabeçalho, depois |---|---|, depois as linhas.");
                }

                saida.Add(new JsonObject { ["tipo"] = "paragrafo", ["trechos"] = Trechos(p.Inline, linha) });
                break;

            case ListBlock l:
                var itens = new JsonArray();
                AdicionarItens(l, itens, 0, linhaInicial);
                saida.Add(new JsonObject { ["tipo"] = "lista", ["ordenada"] = l.IsOrdered, ["itens"] = itens });
                break;

            case QuoteBlock q:
                var trechos = new JsonArray();
                foreach (var filho in q.OfType<ParagraphBlock>())
                {
                    if (trechos.Count > 0)
                    {
                        trechos.Add(new JsonObject { ["texto"] = " " });
                    }

                    foreach (var t in Trechos(filho.Inline, linha))
                    {
                        trechos.Add(t!.DeepClone());
                    }
                }

                saida.Add(new JsonObject { ["tipo"] = "citacao", ["trechos"] = trechos });
                break;

            case Table t:
                saida.Add(Tabela(t, linha));
                break;

            case CustomContainer cc:
                saida.Add(Caixa(cc, linhaInicial, linha));
                break;

            case FencedCodeBlock f:
                var cod = new JsonObject { ["tipo"] = "codigo", ["texto"] = f.Lines.ToString() };
                var lingua = f.Info?.Trim().ToLowerInvariant();
                if (!string.IsNullOrEmpty(lingua))
                {
                    cod["linguagem"] = lingua;
                }

                saida.Add(cod);
                break;

            case CodeBlock c:
                saida.Add(new JsonObject { ["tipo"] = "codigo", ["texto"] = c.Lines.ToString() });
                break;

            case HtmlBlock:
                Erro(linha, "HTML não é permitido no conteúdo. Use só Markdown.");
                break;

            case ThematicBreakBlock:
                Erro(linha, "Linha horizontal não é suportada (e \"---\" separa as telas).");
                break;

            case LinkReferenceDefinitionGroup:
                break;

            default:
                Erro(linha, $"Elemento de Markdown não suportado: {bloco.GetType().Name}.");
                break;
        }
    }

    /// <summary>
    /// Estilos de <c>:::estilo Título</c>. Os de título obrigatório nomeiam o que apresentam (o conceito, a situação).
    /// </summary>
    public static readonly IReadOnlyDictionary<string, bool> EstilosCaixa = new Dictionary<string, bool>(StringComparer.Ordinal)
    {
        ["objetivos"] = false,   // o que a pessoa vai conseguir fazer ao fim da lição (abre toda lição)
        ["conceito"] = true,     // termo novo: título = o termo; corpo = definição curta + exemplo
        ["retoma"] = false,      // relembra o que já foi visto antes de construir em cima
        ["nota"] = false,        // informação complementar
        ["dica"] = false,        // atalho, boa prática
        ["atencao"] = false,     // risco, erro caro
        ["erro-comum"] = false,  // o erro que quase todo mundo comete, e como evitar
        ["destaque"] = false,    // a regra prática que a pessoa deve levar da tela
        ["vida-real"] = true,    // situação concreta de trabalho: título = a situação
        ["resultado"] = false,   // o que o comando/ação produz (normalmente uma tabela)
        ["leitura"] = false,     // só no modo leitura: o texto que a cena (visual:) já mostra no modo visual
    };

    private JsonObject Caixa(CustomContainer cc, int linhaInicial, int linha)
    {
        var estilo = cc.Info?.Trim() ?? "";
        var titulo = cc.Arguments?.Trim();
        if (!EstilosCaixa.TryGetValue(estilo, out var exigeTitulo))
        {
            Erro(linha, $"Caixa \":::{estilo}\" não existe. Use: {string.Join(", ", EstilosCaixa.Keys)}.");
        }
        else if (exigeTitulo && string.IsNullOrWhiteSpace(titulo))
        {
            Erro(linha, $"A caixa \":::{estilo}\" precisa de título na mesma linha (ex.: \":::{estilo} {(estilo == "conceito" ? "SELECT" : "O relatório do fim do mês")}\").");
        }

        var blocos = new JsonArray();
        foreach (var filho in cc)
        {
            if (filho is CustomContainer interna)
            {
                // Só o texto do modo leitura guarda outras caixas (o conceito, o resultado...): abra com
                // "::::leitura" (4 dois-pontos) e feche com "::::", para as caixas de dentro usarem ":::".
                if (estilo == "leitura" && interna.Info?.Trim() != "leitura")
                {
                    blocos.Add(Caixa(interna, linhaInicial, linhaInicial + interna.Line));
                }
                else
                {
                    Erro(linhaInicial + filho.Line, estilo == "leitura"
                        ? ":::leitura dentro de :::leitura não existe."
                        : "Caixa dentro de caixa só existe dentro de ::::leitura (abra com 4 dois-pontos, feche com \"::::\").");
                }

                continue;
            }

            ConverterBloco(filho, blocos, linhaInicial);
        }

        if (blocos.Count == 0)
        {
            Erro(linha, $"A caixa \":::{estilo}\" está vazia (feche com \":::\" numa linha própria, depois do texto).");
        }

        var caixa = new JsonObject { ["tipo"] = "caixa", ["estilo"] = estilo, ["blocos"] = blocos };
        if (!string.IsNullOrWhiteSpace(titulo))
        {
            caixa["titulo"] = titulo;
        }

        return caixa;
    }

    private void AdicionarItens(ListBlock lista, JsonArray itens, int nivel, int linhaInicial)
    {
        foreach (var item in lista.OfType<ListItemBlock>())
        {
            var trechos = new JsonArray();
            foreach (var filho in item)
            {
                switch (filho)
                {
                    case ParagraphBlock p:
                        if (trechos.Count > 0)
                        {
                            trechos.Add(new JsonObject { ["texto"] = " " });
                        }

                        foreach (var t in Trechos(p.Inline, linhaInicial + p.Line))
                        {
                            trechos.Add(t!.DeepClone());
                        }

                        break;
                    case ListBlock sub:
                        itens.Add(new JsonObject { ["nivel"] = nivel, ["trechos"] = trechos });
                        trechos = null;
                        AdicionarItens(sub, itens, nivel + 1, linhaInicial);
                        break;
                    default:
                        Erro(linhaInicial + filho.Line, "Dentro de listas use só texto e sublistas.");
                        break;
                }

                if (trechos is null)
                {
                    break;
                }
            }

            if (trechos is not null)
            {
                itens.Add(new JsonObject { ["nivel"] = nivel, ["trechos"] = trechos });
            }
        }
    }

    private JsonObject Tabela(Table tabela, int linha)
    {
        var cabecalho = new JsonArray();
        var linhas = new JsonArray();
        foreach (var row in tabela.OfType<TableRow>())
        {
            var celulas = new JsonArray();
            foreach (var celula in row.OfType<TableCell>())
            {
                var trechos = new JsonArray();
                foreach (var p in celula.OfType<ParagraphBlock>())
                {
                    foreach (var t in Trechos(p.Inline, linha))
                    {
                        trechos.Add(t!.DeepClone());
                    }
                }

                celulas.Add(trechos);
            }

            if (row.IsHeader && cabecalho.Count == 0)
            {
                foreach (var c in celulas)
                {
                    cabecalho.Add(c!.DeepClone());
                }
            }
            else
            {
                linhas.Add(celulas);
            }
        }

        if (cabecalho.Count == 0)
        {
            Erro(linha, "Tabela sem cabeçalho: a primeira linha precisa ser o cabeçalho, seguida de |---|.");
        }

        return new JsonObject { ["tipo"] = "tabela", ["cabecalho"] = cabecalho, ["linhas"] = linhas };
    }

    private static LinkInline? ImagemSozinha(ParagraphBlock p)
    {
        if (p.Inline is null)
        {
            return null;
        }

        var filhos = p.Inline.Where(i => !(i is LiteralInline l && l.Content.IsEmptyOrWhitespace())).ToList();
        return filhos is [LinkInline { IsImage: true } img] ? img : null;
    }

    private JsonObject Imagem(LinkInline img, int linha)
    {
        var alt = TextoPlano(img).Trim();
        if (string.IsNullOrWhiteSpace(alt))
        {
            Erro(linha, "Imagem sem texto alternativo: escreva ![descrição](midia/arquivo.png).");
        }

        var midia = resolverMidia(img.Url ?? "");
        if (midia is null)
        {
            Erro(linha, $"Imagem não encontrada no curso: {img.Url}. Use um arquivo da pasta midia/.");
        }
        else if (!midia.ContentType.StartsWith("image/", StringComparison.Ordinal))
        {
            Erro(linha, $"{img.Url} não é uma imagem.");
        }

        return new JsonObject { ["tipo"] = "imagem", ["midia"] = midia?.Hash ?? "", ["alt"] = alt };
    }

    private JsonArray Trechos(ContainerInline? inlines, int linha)
    {
        var saida = new JsonArray();
        if (inlines is not null)
        {
            AdicionarTrechos(inlines, saida, new Estilo(false, false, null), linha);
        }

        return saida;
    }

    private void AdicionarTrechos(ContainerInline container, JsonArray saida, Estilo estilo, int linha)
    {
        foreach (var inline in container)
        {
            switch (inline)
            {
                case LiteralInline l:
                    Texto(saida, l.Content.ToString(), estilo, codigo: false);
                    break;
                case HtmlEntityInline e:
                    Texto(saida, e.Transcoded.ToString(), estilo, codigo: false);
                    break;
                case CodeInline c:
                    Texto(saida, c.Content, estilo, codigo: true);
                    break;
                case LineBreakInline:
                    Texto(saida, " ", estilo, codigo: false);
                    break;
                case EmphasisInline em:
                    var novo = em.DelimiterCount >= 2 ? estilo with { Negrito = true } : estilo with { Italico = true };
                    AdicionarTrechos(em, saida, novo, linha);
                    break;
                case LinkInline { IsImage: true }:
                    Erro(linha, "Imagem no meio do texto não é suportada: deixe a imagem sozinha no parágrafo.");
                    break;
                case LinkInline link:
                    AdicionarTrechos(link, saida, estilo with { Link = ValidarLink(link.Url, linha) }, linha);
                    break;
                case AutolinkInline auto:
                    var url = ValidarLink(auto.Url, linha);
                    Texto(saida, auto.Url, estilo with { Link = url }, codigo: false);
                    break;
                case HtmlInline:
                    Erro(linha, "HTML não é permitido no conteúdo. Use só Markdown.");
                    break;
                case ContainerInline outro:
                    AdicionarTrechos(outro, saida, estilo, linha);
                    break;
                default:
                    Erro(linha, $"Elemento de texto não suportado: {inline.GetType().Name}.");
                    break;
            }
        }
    }

    private string? ValidarLink(string? url, int linha)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps)
        {
            return uri.AbsoluteUri;
        }

        Erro(linha, $"Link inválido: \"{url}\". Só são aceitos links https://.");
        return null;
    }

    private static void Texto(JsonArray saida, string texto, Estilo estilo, bool codigo)
    {
        if (texto.Length == 0)
        {
            return;
        }

        // Junta com o trecho anterior quando o estilo é o mesmo (o Markdig quebra o texto em vários pedaços).
        if (saida.Count > 0 && saida[^1] is JsonObject anterior && MesmoEstilo(anterior, estilo, codigo))
        {
            anterior["texto"] = anterior["texto"]!.GetValue<string>() + texto;
            return;
        }

        var t = new JsonObject { ["texto"] = texto };
        if (estilo.Negrito)
        {
            t["negrito"] = true;
        }

        if (estilo.Italico)
        {
            t["italico"] = true;
        }

        if (codigo)
        {
            t["codigo"] = true;
        }

        if (estilo.Link is not null)
        {
            t["link"] = estilo.Link;
        }

        saida.Add(t);
    }

    private static bool MesmoEstilo(JsonObject t, Estilo e, bool codigo) =>
        (t["negrito"] is not null) == e.Negrito
        && (t["italico"] is not null) == e.Italico
        && (t["codigo"] is not null) == codigo
        && t["link"]?.GetValue<string>() == e.Link;

    private static string TextoPlano(ContainerInline container)
    {
        var sb = new StringBuilder();
        foreach (var i in container.Descendants<LiteralInline>())
        {
            sb.Append(i.Content.ToString());
        }

        return sb.ToString();
    }

    private void Erro(int linha, string mensagem) => problemas.Add(new Problema($"{arquivo}:{linha}", mensagem));

    private sealed record Estilo(bool Negrito, bool Italico, string? Link);
}
