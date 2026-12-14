namespace Cursos.Conteudo.Compartilhado;

/// <summary>Público de um curso, declarado no <c>curso.yaml</c> (PLANO-TECNICO 2.5 e 2.6).</summary>
public enum PublicoCurso
{
    Interno = 0,
    Externo = 1,
    Ambos = 2,
}

/// <summary>Cursos internos nunca chegam a usuários externos.</summary>
public static class RegraPublicoCurso
{
    public static bool PodeSerAtribuido(PublicoCurso publico, bool alvoEhExterno) =>
        !alvoEhExterno || publico is PublicoCurso.Externo or PublicoCurso.Ambos;
}
