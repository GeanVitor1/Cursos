using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Cursos.Conteudo.Pacotes.Yaml;
using Cursos.Conteudo.Compartilhado;
using Cursos.Conteudo.Compartilhado;
using YamlDotNet.Core;
using YamlDotNet.Serialization;
using YamlDotNet.Serialization.NamingConventions;

namespace Cursos.Conteudo.Pacotes;

/// <summary>
/// Lê e valida a pasta <c>conteudo/</c> (PLANO-TECNICO 2.6). Usado no CI (<c>td-conteudo validar</c>) e no deploy
/// (<c>td-conteudo importar</c>): o que passa aqui é exatamente o que vai para o banco.
/// <code>
/// conteudo/
///   academias.yaml
///   competencias.yaml                   níveis de cada competência (trilhas por nível)
///   trilhas/&lt;id&gt;.yaml
///   cursos/&lt;id&gt;/curso.yaml
///   cursos/&lt;id&gt;/modulos/*.md      telas, cada uma com um cabeçalho entre linhas "---"
///   cursos/&lt;id&gt;/avaliacao.yaml   prova (opcional)
///   cursos/&lt;id&gt;/simulacoes/*.json simulações citadas pelas telas "simulacao"
///   cursos/&lt;id&gt;/midia/*            imagens e PDFs
/// </code>
/// </summary>
public static partial class LeitorPacotes
{
    public const int MaxTitulo = 200;
    public const int MaxDescricao = 1000;
    public const int MaxTextoAlternativa = 500;

    private static readonly IDeserializer Deserializador = new DeserializerBuilder()
        .WithNamingConvention(CamelCaseNamingConvention.Instance)
        .Build();

    private static readonly string[] ExtensoesTexto = [".yaml", ".yml", ".md", ".json", ".txt"];

    /// <param name="exigirQualidade">Aplica o padrão de qualidade (<see cref="PortaoQualidade"/>). Só testes de infraestrutura, com cursos mínimos, desligam.</param>
    public static ResultadoLeitura Ler(string pasta, bool exigirQualidade = true)
    {
        var problemas = new List<Problema>();
        var raiz = new DirectoryInfo(pasta);
        if (!raiz.Exists)
        {
            problemas.Add(new Problema(pasta, "Pasta de conteúdo não encontrada."));
            return new ResultadoLeitura(new PacoteConteudo([], [], [], []), problemas);
        }

        var academias = LerAcademias(raiz, problemas);
        var cursos = LerCursos(raiz, problemas, exigirQualidade);
        var trilhas = LerTrilhas(raiz, problemas, academias.Select(a => a.Id).ToHashSet(StringComparer.Ordinal), cursos.Select(c => c.Id).ToHashSet(StringComparer.Ordinal));
        var competencias = LerCompetencias(raiz, problemas, trilhas);

        foreach (var c in cursos.Where(c => !trilhas.Any(t => t.Cursos.Contains(c.Id))))
        {
            problemas.Add(new Problema($"cursos/{c.Id}", "Curso não está em nenhuma trilha: ninguém conseguirá estudá-lo.", Erro: false));
        }

        var idsCompetencias = competencias.Select(c => c.Id).ToHashSet(StringComparer.Ordinal);
        foreach (var c in cursos)
        {
            foreach (var comp in c.Competencias.Where(x => !idsCompetencias.Contains(x)))
            {
                problemas.Add(new Problema($"cursos/{c.Id}/curso.yaml", $"Competência \"{comp}\" não existe em competencias.yaml."));
            }
        }

        return new ResultadoLeitura(new PacoteConteudo(academias, trilhas, cursos, competencias), problemas);
    }

    /// <summary>
    /// <c>competencias.yaml</c> (opcional). Níveis em ordem (1 = primeiro); cada nível lista as trilhas que a pessoa
    /// precisa concluir para alcançá-lo. Até 4 níveis (Iniciante, Praticante, Proficiente, Referência no protótipo).
    /// </summary>
    private static List<CompetenciaPacote> LerCompetencias(DirectoryInfo raiz, List<Problema> problemas, List<TrilhaPacote> trilhas)
    {
        const string arquivo = "competencias.yaml";
        var caminho = Path.Combine(raiz.FullName, arquivo);
        var saida = new List<CompetenciaPacote>();
        if (!File.Exists(caminho))
        {
            return saida;
        }

        var yaml = Desserializar<CompetenciasYaml>(caminho, arquivo, problemas);
        var idsTrilhas = trilhas.Select(t => t.Id).ToHashSet(StringComparer.Ordinal);
        var ordem = 0;
        foreach (var c in yaml?.Competencias ?? [])
        {
            var onde = $"{arquivo} ({c.Id ?? "sem id"})";
            if (!ValidarId(c.Id, onde, problemas) || !ValidarTitulo(c.Titulo, onde, problemas))
            {
                continue;
            }

            ValidarDescricao(c.Descricao, onde, problemas);
            if (saida.Any(x => x.Id == c.Id))
            {
                problemas.Add(new Problema(onde, "Id de competência repetido."));
                continue;
            }

            var niveis = new List<NivelPacote>();
            var lista = c.Niveis ?? [];
            if (lista.Count is < 1 or > 4)
            {
                problemas.Add(new Problema(onde, "Informe de 1 a 4 níveis em \"niveis\"."));
            }

            var usadas = new HashSet<string>(StringComparer.Ordinal);
            for (var n = 0; n < lista.Count; n++)
            {
                var nv = lista[n];
                if (!ValidarTitulo(nv.Titulo, $"{onde} nível {n + 1}", problemas))
                {
                    continue;
                }

                var ts = nv.Trilhas ?? [];
                if (ts.Count == 0)
                {
                    problemas.Add(new Problema(onde, $"Nível {n + 1}: informe ao menos uma trilha."));
                }

                foreach (var t in ts)
                {
                    if (!idsTrilhas.Contains(t))
                    {
                        problemas.Add(new Problema(onde, $"Nível {n + 1}: trilha \"{t}\" não existe em trilhas/."));
                    }
                    else if (!usadas.Add(t))
                    {
                        problemas.Add(new Problema(onde, $"Trilha \"{t}\" repetida em mais de um nível."));
                    }
                }

                niveis.Add(new NivelPacote(n + 1, nv.Titulo!.Trim(), ts));
            }

            saida.Add(new CompetenciaPacote(c.Id!, c.Titulo!.Trim(), Limpar(c.Descricao), ordem++, niveis));
        }

        return saida;
    }

    /// <summary>
    /// Hash do pacote de um curso: caminhos em ordem + conteúdo. Finais de linha e BOM são normalizados nos arquivos
    /// de texto, para o mesmo conteúdo dar o mesmo hash no Windows e no Linux (senão cada checkout geraria versão nova).
    /// </summary>
    public static string CalcularHash(DirectoryInfo pastaCurso)
    {
        using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var arquivos = pastaCurso.EnumerateFiles("*", SearchOption.AllDirectories)
            .Select(f => (Relativo: Relativo(pastaCurso, f), Arquivo: f))
            .OrderBy(x => x.Relativo, StringComparer.Ordinal);
        foreach (var (relativo, arquivo) in arquivos)
        {
            var bytes = File.ReadAllBytes(arquivo.FullName);
            if (ExtensoesTexto.Contains(arquivo.Extension.ToLowerInvariant()))
            {
                bytes = Encoding.UTF8.GetBytes(NormalizarTexto(Encoding.UTF8.GetString(bytes)));
            }

            sha.AppendData(Encoding.UTF8.GetBytes($"{relativo}\n{bytes.Length.ToString(CultureInfo.InvariantCulture)}\n"));
            sha.AppendData(bytes);
        }

        return Convert.ToHexStringLower(sha.GetHashAndReset());
    }

    private static List<AcademiaPacote> LerAcademias(DirectoryInfo raiz, List<Problema> problemas)
    {
        const string arquivo = "academias.yaml";
        var caminho = Path.Combine(raiz.FullName, arquivo);
        if (!File.Exists(caminho))
        {
            problemas.Add(new Problema(arquivo, "Arquivo obrigatório não encontrado."));
            return [];
        }

        var yaml = Desserializar<AcademiasYaml>(caminho, arquivo, problemas);
        var saida = new List<AcademiaPacote>();
        if (yaml?.Academias is null or { Count: 0 })
        {
            problemas.Add(new Problema(arquivo, "Informe ao menos uma academia em \"academias\"."));
            return saida;
        }

        var ordem = 0;
        foreach (var a in yaml.Academias)
        {
            var onde = $"{arquivo} ({a.Id ?? "sem id"})";
            if (!ValidarId(a.Id, onde, problemas) || !ValidarTitulo(a.Titulo, onde, problemas))
            {
                continue;
            }

            ValidarDescricao(a.Descricao, onde, problemas);
            if (saida.Any(x => x.Id == a.Id))
            {
                problemas.Add(new Problema(onde, "Id de academia repetido."));
                continue;
            }

            saida.Add(new AcademiaPacote(a.Id!, a.Titulo!.Trim(), Limpar(a.Descricao), ordem++));
        }

        return saida;
    }

    private static List<TrilhaPacote> LerTrilhas(DirectoryInfo raiz, List<Problema> problemas, HashSet<string> academias, HashSet<string> cursos)
    {
        var pasta = new DirectoryInfo(Path.Combine(raiz.FullName, "trilhas"));
        var saida = new List<TrilhaPacote>();
        if (!pasta.Exists)
        {
            problemas.Add(new Problema("trilhas/", "Pasta de trilhas não encontrada.", Erro: false));
            return saida;
        }

        foreach (var f in pasta.EnumerateFiles().OrderBy(f => f.Name, StringComparer.Ordinal))
        {
            var arquivo = $"trilhas/{f.Name}";
            if (f.Extension is not ".yaml")
            {
                problemas.Add(new Problema(arquivo, "Só arquivos .yaml na pasta de trilhas."));
                continue;
            }

            var t = Desserializar<TrilhaYaml>(f.FullName, arquivo, problemas);
            if (t is null || !ValidarId(t.Id, arquivo, problemas) || !ValidarTitulo(t.Titulo, arquivo, problemas))
            {
                continue;
            }

            ValidarDescricao(t.Descricao, arquivo, problemas);
            if (Path.GetFileNameWithoutExtension(f.Name) != t.Id)
            {
                problemas.Add(new Problema(arquivo, $"O nome do arquivo deve ser o id da trilha ({t.Id}.yaml)."));
            }

            if (t.Academia is null || !academias.Contains(t.Academia))
            {
                problemas.Add(new Problema(arquivo, $"Academia \"{t.Academia}\" não existe em academias.yaml."));
            }

            var listaCursos = t.Cursos ?? [];
            if (listaCursos.Count == 0)
            {
                problemas.Add(new Problema(arquivo, "A trilha precisa de ao menos um curso."));
            }

            foreach (var c in listaCursos.Where(c => !cursos.Contains(c)))
            {
                problemas.Add(new Problema(arquivo, $"Curso \"{c}\" não existe em cursos/."));
            }

            if (listaCursos.Distinct(StringComparer.Ordinal).Count() != listaCursos.Count)
            {
                problemas.Add(new Problema(arquivo, "Curso repetido na trilha."));
            }

            if (t.PrazoPadraoDias is < 1 or > 365)
            {
                problemas.Add(new Problema(arquivo, "prazoPadraoDias deve ficar entre 1 e 365."));
            }

            var setores = new List<string>();
            foreach (var s in t.Obrigatoria?.Setores ?? [])
            {
                var normalizado = NormalizarSetor(s);
                if (normalizado is null)
                {
                    problemas.Add(new Problema(arquivo, $"Setor inválido em obrigatoria.setores: \"{s}\". Use o caminho do grupo no Keycloak (ex.: /setores/diretoria/tecnologia)."));
                    continue;
                }

                setores.Add(normalizado);
            }

            if (saida.Any(x => x.Id == t.Id))
            {
                problemas.Add(new Problema(arquivo, "Id de trilha repetido."));
                continue;
            }

            saida.Add(new TrilhaPacote(t.Id!, t.Titulo!.Trim(), Limpar(t.Descricao), t.Academia ?? "", listaCursos, t.PrazoPadraoDias, setores, t.Obrigatoria?.IncluirSubsetores ?? true));
        }

        return saida;
    }

    private static List<CursoPacote> LerCursos(DirectoryInfo raiz, List<Problema> problemas, bool exigirQualidade)
    {
        var pasta = new DirectoryInfo(Path.Combine(raiz.FullName, "cursos"));
        var saida = new List<CursoPacote>();
        if (!pasta.Exists)
        {
            problemas.Add(new Problema("cursos/", "Pasta de cursos não encontrada.", Erro: false));
            return saida;
        }

        foreach (var dir in pasta.EnumerateDirectories().OrderBy(d => d.Name, StringComparer.Ordinal))
        {
            if (LerCurso(dir, problemas, exigirQualidade) is { } curso)
            {
                saida.Add(curso);
            }
        }

        return saida;
    }

    private static CursoPacote? LerCurso(DirectoryInfo dir, List<Problema> problemas, bool exigirQualidade)
    {
        var baseArq = $"cursos/{dir.Name}";
        var arquivo = $"{baseArq}/curso.yaml";
        var caminho = Path.Combine(dir.FullName, "curso.yaml");
        if (!File.Exists(caminho))
        {
            problemas.Add(new Problema(arquivo, "Arquivo obrigatório não encontrado."));
            return null;
        }

        var antes = problemas.Count(p => p.Erro);
        var c = Desserializar<CursoYaml>(caminho, arquivo, problemas);
        if (c is null || !ValidarId(c.Id, arquivo, problemas) || !ValidarTitulo(c.Titulo, arquivo, problemas))
        {
            return null;
        }

        ValidarDescricao(c.Descricao, arquivo, problemas);
        if (dir.Name != c.Id)
        {
            problemas.Add(new Problema(arquivo, $"O nome da pasta deve ser o id do curso (cursos/{c.Id})."));
        }

        PublicoCurso publico = PublicoCurso.Interno;
        switch (c.Publico)
        {
            case "interno": publico = PublicoCurso.Interno; break;
            case "externo": publico = PublicoCurso.Externo; break;
            case "ambos": publico = PublicoCurso.Ambos; break;
            default:
                problemas.Add(new Problema(arquivo, "publico é obrigatório: interno, externo ou ambos."));
                break;
        }

        var regra = RegraNovaVersao.Manter;
        switch (c.AoPublicarNovaVersao)
        {
            case null or "manter": break;
            case "migrar": regra = RegraNovaVersao.Migrar; break;
            default:
                problemas.Add(new Problema(arquivo, "aoPublicarNovaVersao deve ser manter ou migrar."));
                break;
        }

        if (c.DuracaoMinutos is null or < 1 or > 600)
        {
            problemas.Add(new Problema(arquivo, "duracaoMinutos é obrigatório (1 a 600)."));
        }

        if (c.Xp is < 0 or > 10000)
        {
            problemas.Add(new Problema(arquivo, "xp deve ficar entre 0 e 10000."));
        }

        foreach (var comp in c.Competencias ?? [])
        {
            if (!IdValido().IsMatch(comp))
            {
                problemas.Add(new Problema(arquivo, $"Competência inválida: \"{comp}\" (use letras minúsculas, números e hífen)."));
            }
        }

        var midias = LerMidias(dir, baseArq, problemas);
        var usadas = new HashSet<string>(StringComparer.Ordinal);
        MidiaPacote? Resolver(string referencia)
        {
            var rel = referencia.Replace('\\', '/').TrimStart('.', '/');
            if (midias.TryGetValue(rel, out var m))
            {
                usadas.Add(rel);
                return m;
            }

            return null;
        }

        // Simulações: arquivos JSON em simulacoes/, citados pelas telas "tipo: simulacao".
        var simulacoesUsadas = new HashSet<string>(StringComparer.Ordinal);
        string? ResolverSimulacao(string referencia)
        {
            var rel = referencia.Replace('\\', '/').TrimStart('.', '/');
            if (!rel.StartsWith("simulacoes/", StringComparison.Ordinal) || rel.Contains("..", StringComparison.Ordinal) || !rel.EndsWith(".json", StringComparison.Ordinal))
            {
                return null;
            }

            var caminhoSim = Path.Combine(dir.FullName, rel);
            if (!File.Exists(caminhoSim))
            {
                return null;
            }

            simulacoesUsadas.Add(rel);
            return NormalizarTexto(File.ReadAllText(caminhoSim, Encoding.UTF8));
        }

        var primeiraTela = new Dictionary<string, int>(StringComparer.Ordinal);
        var telasAntes = 0;
        var modulos = new List<ModuloPacote>();
        var licoes = new List<(string Arquivo, ModuloPacote Modulo)>();
        if (c.Modulos is null or { Count: 0 })
        {
            problemas.Add(new Problema(arquivo, "Informe os módulos em \"modulos\" (arquivo e título)."));
        }

        foreach (var m in c.Modulos ?? [])
        {
            if (!ValidarTitulo(m.Titulo, $"{arquivo} (módulo {m.Arquivo})", problemas))
            {
                continue;
            }

            var relMd = $"modulos/{m.Arquivo}";
            var md = Path.Combine(dir.FullName, "modulos", m.Arquivo ?? "");
            if (m.Arquivo is null || m.Arquivo.Contains("..", StringComparison.Ordinal) || !m.Arquivo.EndsWith(".md", StringComparison.Ordinal) || !File.Exists(md))
            {
                problemas.Add(new Problema(arquivo, $"Módulo \"{m.Titulo}\": arquivo {relMd} não encontrado (precisa ser .md dentro de modulos/)."));
                continue;
            }

            var telas = LerTelas(md, $"{baseArq}/{relMd}", Resolver, problemas, ResolverSimulacao);
            if (telas.Count == 0)
            {
                problemas.Add(new Problema($"{baseArq}/{relMd}", "O módulo não tem nenhuma tela."));
            }

            primeiraTela.TryAdd(m.Arquivo, telasAntes + 1);
            telasAntes += telas.Count;
            var modulo = new ModuloPacote(m.Titulo!.Trim(), telas);
            modulos.Add(modulo);
            licoes.Add(($"{baseArq}/{relMd}", modulo));
        }

        string? avaliacao = null;
        var caminhoAvaliacao = Path.Combine(dir.FullName, "avaliacao.yaml");
        if (File.Exists(caminhoAvaliacao) && Desserializar<AvaliacaoYaml>(caminhoAvaliacao, $"{baseArq}/avaliacao.yaml", problemas) is { } av)
        {
            avaliacao = LeitorAvaliacao.Ler(av, $"{baseArq}/avaliacao.yaml", primeiraTela, Resolver, problemas);
        }

        if (exigirQualidade)
        {
            PortaoQualidade.Verificar(arquivo, licoes, c.DuracaoMinutos ?? 0, avaliacao is not null, problemas);
        }

        var pastaSim = new DirectoryInfo(Path.Combine(dir.FullName, "simulacoes"));
        if (pastaSim.Exists)
        {
            foreach (var f in pastaSim.EnumerateFiles("*", SearchOption.AllDirectories).Where(f => !simulacoesUsadas.Contains(Relativo(dir, f))))
            {
                problemas.Add(new Problema($"{baseArq}/{Relativo(dir, f)}", "Simulação não usada em nenhuma tela.", Erro: false));
            }
        }

        var listados = (c.Modulos ?? []).Select(m => m.Arquivo).ToHashSet(StringComparer.Ordinal);
        var pastaModulos = new DirectoryInfo(Path.Combine(dir.FullName, "modulos"));
        if (pastaModulos.Exists)
        {
            foreach (var f in pastaModulos.EnumerateFiles().Where(f => !listados.Contains(f.Name)))
            {
                problemas.Add(new Problema($"{baseArq}/modulos/{f.Name}", "Arquivo não listado em curso.yaml: não será publicado.", Erro: false));
            }
        }

        foreach (var naoUsada in midias.Keys.Where(k => !usadas.Contains(k)))
        {
            problemas.Add(new Problema($"{baseArq}/{naoUsada}", "Mídia não usada em nenhuma tela.", Erro: false));
        }

        foreach (var extra in dir.EnumerateFileSystemInfos().Where(f => f.Name is not ("curso.yaml" or "modulos" or "midia" or "avaliacao.yaml" or "simulacoes")))
        {
            problemas.Add(new Problema($"{baseArq}/{extra.Name}", "Arquivo ou pasta fora do formato do pacote.", Erro: false));
        }

        if (problemas.Count(p => p.Erro) > antes)
        {
            return null;
        }

        return new CursoPacote(
            c.Id!,
            c.Titulo!.Trim(),
            Limpar(c.Descricao),
            publico,
            c.DuracaoMinutos ?? 1,
            c.Xp ?? 0,
            c.Competencias ?? [],
            regra,
            CalcularHash(dir),
            modulos,
            midias.Values.Where(m => usadas.Contains(m.Caminho)).ToList(),
            avaliacao);
    }

    private static Dictionary<string, MidiaPacote> LerMidias(DirectoryInfo dir, string baseArq, List<Problema> problemas)
    {
        var saida = new Dictionary<string, MidiaPacote>(StringComparer.Ordinal);
        var pasta = new DirectoryInfo(Path.Combine(dir.FullName, "midia"));
        if (!pasta.Exists)
        {
            return saida;
        }

        foreach (var f in pasta.EnumerateFiles("*", SearchOption.AllDirectories))
        {
            var rel = Relativo(dir, f);
            var bytes = File.ReadAllBytes(f.FullName);
            var (tipo, erro) = Midias.Identificar(f.Name, bytes);
            if (tipo is null)
            {
                problemas.Add(new Problema($"{baseArq}/{rel}", erro!));
                continue;
            }

            saida[rel] = new MidiaPacote(rel, Convert.ToHexStringLower(SHA256.HashData(bytes)), tipo, bytes);
        }

        return saida;
    }

    /// <summary>
    /// Um módulo é uma sequência de telas. Cada tela começa com um cabeçalho YAML entre duas linhas <c>---</c>,
    /// seguido do texto em Markdown até o próximo <c>---</c>.
    /// </summary>
    internal static List<TelaPacote> LerTelas(string caminho, string arquivo, Func<string, MidiaPacote?> resolverMidia, List<Problema> problemas, Func<string, string?>? resolverSimulacao)
    {
        var linhas = NormalizarTexto(File.ReadAllText(caminho, Encoding.UTF8)).Split('\n');
        return LerTelas(linhas, arquivo, resolverMidia, problemas, resolverSimulacao);
    }

    /// <param name="resolverSimulacao">Caminho <c>simulacoes/x.json</c> → conteúdo do arquivo (ou <c>null</c> se não existe).</param>
    internal static List<TelaPacote> LerTelas(string[] linhas, string arquivo, Func<string, MidiaPacote?> resolverMidia, List<Problema> problemas, Func<string, string?>? resolverSimulacao = null)
    {
        resolverSimulacao ??= _ => null;
        var telas = new List<TelaPacote>();
        var i = 0;
        while (i < linhas.Length && string.IsNullOrWhiteSpace(linhas[i]))
        {
            i++;
        }

        if (i >= linhas.Length)
        {
            return telas;
        }

        if (linhas[i].TrimEnd() != "---")
        {
            problemas.Add(new Problema($"{arquivo}:{i + 1}", "O arquivo deve começar com o cabeçalho da primeira tela (linha \"---\")."));
            return telas;
        }

        while (i < linhas.Length)
        {
            var inicioCabecalho = i + 1;
            i++;
            var cabecalho = new StringBuilder();
            while (i < linhas.Length && linhas[i].TrimEnd() != "---")
            {
                cabecalho.Append(linhas[i]).Append('\n');
                i++;
            }

            if (i >= linhas.Length)
            {
                problemas.Add(new Problema($"{arquivo}:{inicioCabecalho}", "Cabeçalho da tela sem o \"---\" de fechamento."));
                break;
            }

            i++;
            var inicioCorpo = i + 1;
            var corpo = new StringBuilder();
            while (i < linhas.Length && linhas[i].TrimEnd() != "---")
            {
                corpo.Append(linhas[i]).Append('\n');
                i++;
            }

            if (LerTela(cabecalho.ToString(), corpo.ToString(), arquivo, inicioCabecalho, inicioCorpo, resolverMidia, resolverSimulacao, problemas) is { } tela)
            {
                telas.Add(tela);
            }
        }

        return telas;
    }

    private static TelaPacote? LerTela(string cabecalho, string corpo, string arquivo, int linhaCabecalho, int linhaCorpo, Func<string, MidiaPacote?> resolverMidia, Func<string, string?> resolverSimulacao, List<Problema> problemas)
    {
        var onde = $"{arquivo}:{linhaCabecalho}";
        TelaYaml? y;
        try
        {
            y = Deserializador.Deserialize<TelaYaml>(cabecalho);
        }
        catch (YamlException ex)
        {
            problemas.Add(new Problema($"{arquivo}:{linhaCabecalho + (int)ex.Start.Line - 1}", "Cabeçalho da tela inválido: " + MensagemYaml(ex)));
            return null;
        }

        if (y is null || !ValidarTitulo(y.Titulo, onde, problemas))
        {
            if (y is null)
            {
                problemas.Add(new Problema(onde, "Cabeçalho da tela vazio."));
            }

            return null;
        }

        var antes = problemas.Count(p => p.Erro);
        var conversor = new ConversorMarkdown(arquivo, resolverMidia, problemas);
        var blocos = conversor.Converter(corpo, linhaCorpo);
        var conteudo = new JsonObject { ["blocos"] = blocos };
        string? gabarito = null;
        int? minimo = null;
        TipoTela tipo;

        switch (y.Tipo)
        {
            case "texto":
                tipo = TipoTela.Texto;
                if (blocos.Count == 0)
                {
                    problemas.Add(new Problema(onde, "Tela de texto sem texto."));
                }

                break;

            case "video":
                tipo = TipoTela.Video;
                var video = Videos.Interpretar(y.Url);
                if (video is null)
                {
                    problemas.Add(new Problema(onde, $"Vídeo inválido: \"{y.Url}\". Use um link https do YouTube (youtube.com, youtu.be) ou do Vimeo (vimeo.com)."));
                }
                else
                {
                    conteudo["video"] = new JsonObject { ["provedor"] = video.Provedor, ["id"] = video.Id, ["h"] = video.Hash, ["url"] = video.UrlOriginal };
                }

                if (y.MinimoAssistido is < 1 or > 100)
                {
                    problemas.Add(new Problema(onde, "minimoAssistido deve ficar entre 1 e 100 (porcentagem)."));
                }

                minimo = y.MinimoAssistido;
                break;

            case "imagem":
                tipo = TipoTela.Imagem;
                var img = y.Arquivo is null ? null : resolverMidia(y.Arquivo);
                if (img is null || !img.ContentType.StartsWith("image/", StringComparison.Ordinal))
                {
                    problemas.Add(new Problema(onde, $"Imagem não encontrada: \"{y.Arquivo}\". Use um arquivo de imagem da pasta midia/."));
                }

                if (string.IsNullOrWhiteSpace(y.Alt))
                {
                    problemas.Add(new Problema(onde, "Informe alt: a descrição da imagem para quem usa leitor de tela."));
                }

                conteudo["imagem"] = new JsonObject { ["midia"] = img?.Hash ?? "", ["alt"] = Limpar(y.Alt), ["legenda"] = Limpar(y.Legenda) };
                break;

            case "documento":
                tipo = TipoTela.Documento;
                var doc = y.Arquivo is null ? null : resolverMidia(y.Arquivo);
                if (doc is null || doc.ContentType != "application/pdf")
                {
                    problemas.Add(new Problema(onde, $"Documento não encontrado: \"{y.Arquivo}\". Use um PDF da pasta midia/."));
                }

                conteudo["documento"] = new JsonObject
                {
                    ["midia"] = doc?.Hash ?? "",
                    ["nome"] = Path.GetFileName(y.Arquivo ?? ""),
                    ["tamanho"] = doc?.Bytes.Length ?? 0,
                };
                break;

            case "questao":
                tipo = TipoTela.Questao;
                (conteudo["alternativas"], gabarito) = LerAlternativas(y.Alternativas, onde, problemas);
                if (blocos.Count == 0)
                {
                    problemas.Add(new Problema(onde, "Questão sem enunciado: escreva a pergunta abaixo do cabeçalho."));
                }

                break;

            case "simulacao":
                tipo = TipoTela.Simulacao;
                var json = y.Arquivo is null ? null : resolverSimulacao(y.Arquivo);
                if (json is null)
                {
                    problemas.Add(new Problema(onde, $"Simulação não encontrada: \"{y.Arquivo}\". Use um arquivo .json da pasta simulacoes/."));
                    break;
                }

                if (LeitorSimulacao.Ler(json, $"{arquivo} → {y.Arquivo}", resolverMidia, problemas) is { } sim)
                {
                    conteudo["simulacao"] = JsonNode.Parse(sim.ConteudoJson);
                    gabarito = sim.GabaritoJson;
                }

                break;

            case "atividade":
                tipo = TipoTela.Atividade;
                if (blocos.Count == 0)
                {
                    problemas.Add(new Problema(onde, "Atividade sem enunciado: escreva o que a pessoa deve fazer abaixo do cabeçalho."));
                }

                if (LeitorAtividade.Ler(y, onde, problemas) is var (publico, gabAtividade))
                {
                    conteudo["atividade"] = publico;
                    gabarito = gabAtividade;
                }

                break;

            default:
                problemas.Add(new Problema(onde, $"tipo inválido: \"{y.Tipo}\". Use texto, video, imagem, documento, questao, atividade ou simulacao."));
                return null;
        }

        if (y.Visual is not null)
        {
            if (!Visuais.AceitaVisual(tipo))
            {
                problemas.Add(new Problema(onde, "visual só vale para telas de texto, atividade e questão."));
            }
            else if (Visuais.Ler(cabecalho, onde, problemas) is { } visual)
            {
                conteudo["visual"] = visual;
            }
        }

        if (tipo != TipoTela.Video && (y.Url is not null || y.MinimoAssistido is not null))
        {
            problemas.Add(new Problema(onde, "url e minimoAssistido só valem para telas de vídeo."));
        }

        if (tipo != TipoTela.Atividade && (y.Formato ?? y.Explicacao ?? y.Resposta ?? y.Codigo ?? y.Esqueleto ?? y.Linguagem) is not null
            || tipo != TipoTela.Atividade && (y.Dicas ?? y.Respostas ?? y.Itens) is not null
            || tipo != TipoTela.Atividade && (y.Lacunas ?? y.Pares) is not null
            || tipo != TipoTela.Atividade && y.LinhaErrada is not null)
        {
            problemas.Add(new Problema(onde, "formato, dicas, explicacao e os campos de resposta só valem para telas de atividade (tipo: atividade)."));
        }

        if (tipo is not (TipoTela.Questao or TipoTela.Atividade) && y.Alternativas is not null)
        {
            problemas.Add(new Problema(onde, "alternativas só valem para telas de questão."));
        }

        return problemas.Count(p => p.Erro) > antes
            ? null
            : new TelaPacote(tipo, y.Titulo!.Trim(), conteudo.ToJsonString(), gabarito, minimo);
    }

    private static (JsonArray Alternativas, string? Gabarito) LerAlternativas(List<AlternativaYaml>? alternativas, string onde, List<Problema> problemas)
    {
        var publicas = new JsonArray();
        var gabarito = new JsonArray();
        if (alternativas is null or { Count: < 2 or > 6 })
        {
            problemas.Add(new Problema(onde, "A questão precisa de 2 a 6 alternativas."));
            return (publicas, null);
        }

        if (!alternativas.Any(a => a.Correta == true))
        {
            problemas.Add(new Problema(onde, "Marque ao menos uma alternativa com correta: true."));
        }

        for (var n = 0; n < alternativas.Count; n++)
        {
            var a = alternativas[n];
            var id = ((char)('a' + n)).ToString();
            if (string.IsNullOrWhiteSpace(a.Texto) || a.Texto.Length > MaxTextoAlternativa)
            {
                problemas.Add(new Problema(onde, $"Alternativa {id}: texto obrigatório, até {MaxTextoAlternativa} caracteres."));
            }

            if (a.Explicacao is { Length: > MaxDescricao })
            {
                problemas.Add(new Problema(onde, $"Alternativa {id}: explicação com mais de {MaxDescricao} caracteres."));
            }

            publicas.Add(new JsonObject { ["id"] = id, ["texto"] = a.Texto?.Trim() });
            gabarito.Add(new JsonObject { ["id"] = id, ["correta"] = a.Correta == true, ["explicacao"] = Limpar(a.Explicacao) });
        }

        return (publicas, new JsonObject { ["alternativas"] = gabarito }.ToJsonString());
    }

    private static T? Desserializar<T>(string caminho, string arquivo, List<Problema> problemas)
        where T : class
    {
        try
        {
            return Deserializador.Deserialize<T>(NormalizarTexto(File.ReadAllText(caminho, Encoding.UTF8)));
        }
        catch (YamlException ex)
        {
            problemas.Add(new Problema($"{arquivo}:{ex.Start.Line}", MensagemYaml(ex)));
            return null;
        }
    }

    private static string MensagemYaml(YamlException ex) =>
        ex.InnerException is { } inner ? inner.Message : ex.Message;

    private static bool ValidarId(string? id, string onde, List<Problema> problemas)
    {
        if (id is null || id.Length > 80 || !IdValido().IsMatch(id))
        {
            problemas.Add(new Problema(onde, $"id inválido: \"{id}\". Use letras minúsculas, números e hífen (ex.: phishing-basico), até 80 caracteres."));
            return false;
        }

        return true;
    }

    private static bool ValidarTitulo(string? titulo, string onde, List<Problema> problemas)
    {
        if (string.IsNullOrWhiteSpace(titulo) || titulo.Length > MaxTitulo)
        {
            problemas.Add(new Problema(onde, $"titulo é obrigatório, até {MaxTitulo} caracteres."));
            return false;
        }

        return true;
    }

    private static void ValidarDescricao(string? descricao, string onde, List<Problema> problemas)
    {
        if (descricao is { Length: > MaxDescricao })
        {
            problemas.Add(new Problema(onde, $"descricao com mais de {MaxDescricao} caracteres."));
        }
    }

    /// <summary>Mesmo formato do espelho do Keycloak: minúsculo, começando e terminando com "/".</summary>
    internal static string? NormalizarSetor(string? caminho)
    {
        if (string.IsNullOrWhiteSpace(caminho))
        {
            return null;
        }

        var partes = caminho.Trim().ToLowerInvariant().Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (partes.Length < 2 || partes[0] is not ("setores" or "externos") || partes.Contains("_gestores"))
        {
            return null;
        }

        return "/" + string.Join('/', partes) + "/";
    }

    private static string? Limpar(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

    private static string NormalizarTexto(string texto) => texto.TrimStart('﻿').Replace("\r\n", "\n", StringComparison.Ordinal);

    private static string Relativo(DirectoryInfo raiz, FileInfo arquivo) =>
        Path.GetRelativePath(raiz.FullName, arquivo.FullName).Replace('\\', '/');

    [GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial Regex IdValido();
}
