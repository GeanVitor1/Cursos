using Cursos.Conteudo.Compartilhado;
using Cursos.Conteudo.Compartilhado;

namespace Cursos.Conteudo.Pacotes;

/// <summary>Problema encontrado na validação. <see cref="Erro"/> = bloqueia a importação; senão é só aviso.</summary>
public sealed record Problema(string Arquivo, string Mensagem, bool Erro = true)
{
    public override string ToString() => $"{(Erro ? "ERRO" : "aviso")} {Arquivo}: {Mensagem}";
}

/// <summary>Conteúdo inteiro da pasta <c>conteudo/</c>, já validado e convertido.</summary>
public sealed record PacoteConteudo(
    IReadOnlyList<AcademiaPacote> Academias,
    IReadOnlyList<TrilhaPacote> Trilhas,
    IReadOnlyList<CursoPacote> Cursos,
    IReadOnlyList<CompetenciaPacote> Competencias);

/// <summary>Competência (<c>competencias.yaml</c>): cada nível é alcançado concluindo as trilhas dele.</summary>
public sealed record CompetenciaPacote(string Id, string Titulo, string? Descricao, int Ordem, IReadOnlyList<NivelPacote> Niveis);

public sealed record NivelPacote(int Nivel, string Titulo, IReadOnlyList<string> Trilhas);

public sealed record AcademiaPacote(string Id, string Titulo, string? Descricao, int Ordem);

public sealed record TrilhaPacote(
    string Id,
    string Titulo,
    string? Descricao,
    string Academia,
    IReadOnlyList<string> Cursos,
    int? PrazoPadraoDias,
    IReadOnlyList<string> SetoresObrigatorios,
    bool IncluirSubsetores);

public sealed record CursoPacote(
    string Id,
    string Titulo,
    string? Descricao,
    PublicoCurso Publico,
    int DuracaoMinutos,
    int Xp,
    IReadOnlyList<string> Competencias,
    RegraNovaVersao Regra,
    string Hash,
    IReadOnlyList<ModuloPacote> Modulos,
    IReadOnlyList<MidiaPacote> Midias,
    string? AvaliacaoJson = null)
{
    public int TotalTelas => Modulos.Sum(m => m.Telas.Count);
}

public sealed record ModuloPacote(string Titulo, IReadOnlyList<TelaPacote> Telas);

public sealed record TelaPacote(TipoTela Tipo, string Titulo, string ConteudoJson, string? GabaritoJson, int? MinimoAssistido);

/// <param name="Caminho">Relativo à pasta do curso, com "/" (ex.: <c>midia/rede.png</c>).</param>
public sealed record MidiaPacote(string Caminho, string Hash, string ContentType, byte[] Bytes);

public sealed record ResultadoLeitura(PacoteConteudo Pacote, IReadOnlyList<Problema> Problemas)
{
    public bool Valido => !Problemas.Any(p => p.Erro);
}
