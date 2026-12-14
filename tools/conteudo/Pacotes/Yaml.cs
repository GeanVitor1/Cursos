// Formas dos arquivos YAML do pacote (conteudo/schemas/*.schema.json descreve os mesmos campos para o editor).
// Propriedade desconhecida é erro: o YamlDotNet recusa campos que não existem aqui.
#pragma warning disable CA2227 // o YamlDotNet precisa de setters nas coleções
#pragma warning disable CA1002

namespace Cursos.Conteudo.Pacotes.Yaml;

public sealed class AcademiasYaml
{
    public List<AcademiaYaml>? Academias { get; set; }
}

public sealed class AcademiaYaml
{
    public string? Id { get; set; }

    public string? Titulo { get; set; }

    public string? Descricao { get; set; }
}

public sealed class TrilhaYaml
{
    public string? Id { get; set; }

    public string? Titulo { get; set; }

    public string? Descricao { get; set; }

    public string? Academia { get; set; }

    public List<string>? Cursos { get; set; }

    public int? PrazoPadraoDias { get; set; }

    public ObrigatoriaYaml? Obrigatoria { get; set; }
}

public sealed class ObrigatoriaYaml
{
    public List<string>? Setores { get; set; }

    public bool? IncluirSubsetores { get; set; }
}

public sealed class CursoYaml
{
    public string? Id { get; set; }

    public string? Titulo { get; set; }

    public string? Descricao { get; set; }

    /// <summary>Informativo (ex.: "1.2"). A versão que vale é a gerada pelo hash do pacote.</summary>
    public string? Versao { get; set; }

    public string? Publico { get; set; }

    public List<string>? Competencias { get; set; }

    public int? DuracaoMinutos { get; set; }

    public int? Xp { get; set; }

    public string? AoPublicarNovaVersao { get; set; }

    public List<ModuloYaml>? Modulos { get; set; }
}

public sealed class ModuloYaml
{
    public string? Arquivo { get; set; }

    public string? Titulo { get; set; }
}

/// <summary>Cabeçalho (front-matter) de cada tela dentro do Markdown do módulo.</summary>
public sealed class TelaYaml
{
    public string? Tipo { get; set; }

    public string? Titulo { get; set; }

    /// <summary>Vídeo: link do YouTube ou Vimeo.</summary>
    public string? Url { get; set; }

    /// <summary>Vídeo: porcentagem mínima assistida para avançar (1 a 100).</summary>
    public int? MinimoAssistido { get; set; }

    /// <summary>Imagem ou documento: caminho dentro do curso (ex.: <c>midia/rede.png</c>).</summary>
    public string? Arquivo { get; set; }

    public string? Alt { get; set; }

    public string? Legenda { get; set; }

    public List<AlternativaYaml>? Alternativas { get; set; }

    // ----- Atividade (tipo: atividade). Ver LeitorAtividade. -----

    /// <summary>escolha, verdadeiro-falso, completar, ordenar, pares, escrever ou achar-erro.</summary>
    public string? Formato { get; set; }

    /// <summary>De 1 a 3 dicas, da mais sutil à mais direta: uma por erro.</summary>
    public List<string>? Dicas { get; set; }

    /// <summary>Por que a resposta certa é a certa (aparece depois de acertar ou de ver a resposta).</summary>
    public string? Explicacao { get; set; }

    /// <summary>verdadeiro-falso: "verdadeiro" ou "falso".</summary>
    public string? Resposta { get; set; }

    /// <summary>escrever: respostas aceitas (a primeira é a mostrada como solução).</summary>
    public List<string>? Respostas { get; set; }

    /// <summary>completar: código com lacunas {{1}}, {{2}}...; achar-erro: código em que uma linha está errada.</summary>
    public string? Codigo { get; set; }

    /// <summary>completar: para cada lacuna, as respostas aceitas.</summary>
    public List<List<string>>? Lacunas { get; set; }

    /// <summary>ordenar: os itens na ordem certa (a pessoa recebe embaralhado).</summary>
    public List<string>? Itens { get; set; }

    /// <summary>pares: [esquerda, direita] de cada par (a direita é embaralhada).</summary>
    public List<List<string>>? Pares { get; set; }

    /// <summary>achar-erro: número da linha errada em <see cref="Codigo"/> (1 = primeira).</summary>
    public int? LinhaErrada { get; set; }

    /// <summary>escrever: texto inicial da caixa (ex.: "SELECT ___\nFROM ___;").</summary>
    public string? Esqueleto { get; set; }

    /// <summary>escrever, completar, achar-erro: linguagem do código (ex.: sql), só para exibição.</summary>
    public string? Linguagem { get; set; }

    /// <summary>
    /// Experiência visual da tela (ilustração, animação, simulador): <c>componente</c> + os dados dele. Lido à parte
    /// por <c>Visuais</c>, que preserva os tipos dos valores; aqui só para o YamlDotNet aceitar a chave.
    /// </summary>
    public object? Visual { get; set; }
}

public sealed class AlternativaYaml
{
    public string? Texto { get; set; }

    public bool? Correta { get; set; }

    public string? Explicacao { get; set; }
}

/// <summary><c>cursos/&lt;id&gt;/avaliacao.yaml</c>: a prova do curso (PLANO-TECNICO 2.9).</summary>
public sealed class AvaliacaoYaml
{
    public string? Titulo { get; set; }

    /// <summary>Nota mínima para aprovar (porcentagem de acertos, 1 a 100).</summary>
    public int? NotaMinima { get; set; }

    /// <summary>Quantas questões cada tentativa sorteia do banco.</summary>
    public int? QuestoesPorTentativa { get; set; }

    public bool? EmbaralharQuestoes { get; set; }

    public bool? EmbaralharAlternativas { get; set; }

    public List<TopicoYaml>? Topicos { get; set; }

    public List<QuestaoYaml>? Questoes { get; set; }
}

public sealed class TopicoYaml
{
    public string? Id { get; set; }

    public string? Titulo { get; set; }

    /// <summary>Arquivo do módulo a revisar (ex.: <c>02-sinais.md</c>).</summary>
    public string? Modulo { get; set; }
}

public sealed class QuestaoYaml
{
    public string? Id { get; set; }

    public string? Topico { get; set; }

    /// <summary>Markdown (sem HTML).</summary>
    public string? Enunciado { get; set; }

    public List<AlternativaYaml>? Alternativas { get; set; }
}

/// <summary><c>conteudo/competencias.yaml</c>.</summary>
public sealed class CompetenciasYaml
{
    public List<CompetenciaYaml>? Competencias { get; set; }
}

public sealed class CompetenciaYaml
{
    public string? Id { get; set; }

    public string? Titulo { get; set; }

    public string? Descricao { get; set; }

    public List<NivelYaml>? Niveis { get; set; }
}

public sealed class NivelYaml
{
    public string? Titulo { get; set; }

    public List<string>? Trilhas { get; set; }
}
