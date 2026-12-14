using System.Text.RegularExpressions;

namespace Cursos.Conteudo.Pacotes;

/// <param name="Provedor"><c>youtube</c> ou <c>vimeo</c>.</param>
/// <param name="Hash">Vimeo não listado: o parâmetro <c>h</c> do link.</param>
public sealed record VideoRef(string Provedor, string Id, string? Hash, string UrlOriginal);

/// <summary>
/// Vídeos só do YouTube e do Vimeo (PLANO-TECNICO 2.6). A tela guarda só o provedor e o id: o player monta o
/// endereço de incorporação (youtube-nocookie / player.vimeo.com), que é o que a CSP permite em <c>frame-src</c>.
/// </summary>
public static partial class Videos
{
    public static VideoRef? Interpretar(string? url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps)
        {
            return null;
        }

        var host = uri.Host.ToLowerInvariant();
        var partes = uri.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var query = System.Web.HttpUtility.ParseQueryString(uri.Query);

        if (host is "youtu.be")
        {
            return Youtube(partes.FirstOrDefault(), url!);
        }

        if (host is "youtube.com" or "www.youtube.com" or "m.youtube.com" or "www.youtube-nocookie.com" or "youtube-nocookie.com")
        {
            return partes switch
            {
                ["watch"] => Youtube(query["v"], url!),
                ["embed", var id] => Youtube(id, url!),
                ["shorts", var id] => Youtube(id, url!),
                ["live", var id] => Youtube(id, url!),
                _ => null,
            };
        }

        if (host is "vimeo.com" or "www.vimeo.com")
        {
            return partes switch
            {
                [var id] when IdVimeo().IsMatch(id) => new VideoRef("vimeo", id, query["h"], url!),
                [var id, var h] when IdVimeo().IsMatch(id) && HashVimeo().IsMatch(h) => new VideoRef("vimeo", id, h, url!),
                _ => null,
            };
        }

        if (host is "player.vimeo.com" && partes is ["video", var vid] && IdVimeo().IsMatch(vid))
        {
            return new VideoRef("vimeo", vid, query["h"], url!);
        }

        return null;
    }

    /// <summary>Endereço público para conferir se o vídeo existe (oEmbed).</summary>
    public static Uri UrlOEmbed(VideoRef v) => v.Provedor == "youtube"
        ? new Uri($"https://www.youtube.com/oembed?format=json&url={Uri.EscapeDataString("https://www.youtube.com/watch?v=" + v.Id)}")
        : new Uri($"https://vimeo.com/api/oembed.json?url={Uri.EscapeDataString(v.UrlOriginal)}");

    private static VideoRef? Youtube(string? id, string url) =>
        id is not null && IdYoutube().IsMatch(id) ? new VideoRef("youtube", id, null, url) : null;

    [GeneratedRegex("^[A-Za-z0-9_-]{11}$")]
    private static partial Regex IdYoutube();

    [GeneratedRegex("^[0-9]{1,12}$")]
    private static partial Regex IdVimeo();

    [GeneratedRegex("^[0-9a-f]{6,20}$")]
    private static partial Regex HashVimeo();
}
