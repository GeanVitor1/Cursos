namespace Cursos.Conteudo.Compartilhado;

/// <summary>O que acontece com quem já começou um curso quando ele ganha versão nova.</summary>
public enum RegraNovaVersao
{
    /// <summary>Quem já começou continua na versão em que começou (padrão).</summary>
    Manter = 0,

    /// <summary>Quem já começou passa para a versão nova, recomeçando do início.</summary>
    Migrar = 1,
}

/// <summary>Tipo de uma tela do player.</summary>
public enum TipoTela
{
    Texto = 0,
    Video = 1,
    Imagem = 2,
    Documento = 3,
    Questao = 4,
    Simulacao = 5,
    Atividade = 6,
}
