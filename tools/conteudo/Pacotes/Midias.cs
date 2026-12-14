namespace Cursos.Conteudo.Pacotes;

/// <summary>
/// Tipos de mídia aceitos no pacote. O tipo é decidido pela extensão e conferido pelos primeiros bytes do arquivo
/// (um executável renomeado para .png é recusado). SVG fica de fora: pode carregar script.
/// </summary>
public static class Midias
{
    public const int LimiteImagemBytes = 5 * 1024 * 1024;
    public const int LimiteDocumentoBytes = 20 * 1024 * 1024;

    private static readonly Dictionary<string, (string Tipo, byte[][] Assinaturas)> Aceitas = new(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = ("image/png", [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]]),
        [".jpg"] = ("image/jpeg", [[0xFF, 0xD8, 0xFF]]),
        [".jpeg"] = ("image/jpeg", [[0xFF, 0xD8, 0xFF]]),
        [".gif"] = ("image/gif", [[0x47, 0x49, 0x46, 0x38]]),
        [".webp"] = ("image/webp", [[0x52, 0x49, 0x46, 0x46]]),
        [".pdf"] = ("application/pdf", [[0x25, 0x50, 0x44, 0x46, 0x2D]]),
    };

    /// <returns>Content-Type, ou <c>null</c> com a mensagem de erro.</returns>
    public static (string? ContentType, string? Erro) Identificar(string nome, byte[] bytes)
    {
        var ext = Path.GetExtension(nome);
        if (!Aceitas.TryGetValue(ext, out var aceita))
        {
            return (null, $"Tipo de arquivo não aceito ({ext}). Use png, jpg, gif, webp ou pdf.");
        }

        if (!aceita.Assinaturas.Any(a => bytes.AsSpan().StartsWith(a)))
        {
            return (null, $"O conteúdo do arquivo não corresponde à extensão {ext}.");
        }

        var limite = aceita.Tipo == "application/pdf" ? LimiteDocumentoBytes : LimiteImagemBytes;
        if (bytes.Length > limite)
        {
            return (null, $"Arquivo grande demais ({bytes.Length / 1024 / 1024} MB). Limite: {limite / 1024 / 1024} MB.");
        }

        return (aceita.Tipo, null);
    }
}
