// Program.cs
// Requisitos (NuGet):
// - Selenium.WebDriver
// - Selenium.WebDriver.ChromeDriver
// - Selenium.Support

using OpenQA.Selenium;
using OpenQA.Selenium.Chrome;
using OpenQA.Selenium.Support.UI;
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class Program
{
    static readonly HttpClient Http = CreateHttpClient();

    // Termos de vacância (Lei 8.112 e atos correlatos) normalizados sem acento.
    static readonly string[] TermosVacancia = new[]
    {
        "vacancia",
        "declara vacancia",
        "declara vago",
        "cargo vago",
        "vago",
        "aposent",
        "exonera",
        "demit",
        "demiss",
        "falec",
        "obito",
        "posse em outro cargo",
        "inacumul",
    };

    // Falsos positivos frequentes (atos que não geram vaga aproveitável para excedente).
    static readonly string[] TermosBloqueio = new[]
    {
        "pensao",
        "pensionista",
        "suspender",
        "suspensao",
        "concede promocao",
        "conceder promocao",
        "promocao da terceira para a segunda classe",
        "promocao da segunda para a primeira classe",
        "promocao da primeira para a classe especial",
        "pedido de reconsideracao",
        "recurso administrativo",
        "nao conheco do recurso",
        "nao conheco",
        "cassar",
        "cassacao",
        "indefer",
        "indefiro o pedido",
        "indeferir o pedido",
        "cargo em comissao",
        "funcao comissionada",
        "funcao de confianca",
        "dispensa de funcao",
        "dispensa da funcao",
        "dispensa de cargo em comissao",
        "designa",
        "designacao",
        "remocao",
        "remove",
        "cessao",
        "reconducao",
        "reintegracao",
        "reversao",
        "aproveitamento",
        "extrato de rescisao do contrato",
        "contratante",
        "contratado",
        "contratada",
        "comprasnet",
        "contratante:",
        "Dispensar",
        "Designar",
        "promo"
    };

    static readonly Regex[] NomeServidorPatterns = new[]
    {
        new Regex(
            @"ocupado\s+pelo\s+servidor\s+(?<nome>[A-ZÀ-Ý][A-ZÀ-Ý'\- ]{5,}?),\s*matr[ií]culas?",
            RegexOptions.Compiled | RegexOptions.CultureInvariant
        ),
        new Regex(
            @"\b(?:a|ao)\s+(?<nome>[A-ZÀ-Ý][A-ZÀ-Ý'\- ]{5,}?),\s*(?:matr[ií]cula(?:s)?\s+(?:PF\s*n[º°]\s*[\d\.\-]+\s+e\s+)?SIAPE|ocupante\s+do\s+cargo|do\s+quadro\s+de\s+pessoal)",
            RegexOptions.Compiled | RegexOptions.CultureInvariant
        ),
        new Regex(
            @"(?<nome>[A-ZÀ-Ý][A-ZÀ-Ý'\- ]{5,}?),\s*(?:matr[ií]cula(?:s)?\s+(?:PF\s*n[º°]\s*[\d\.\-]+\s+e\s+)?SIAPE|ocupante\s+do\s+cargo|do\s+quadro\s+de\s+pessoal)",
            RegexOptions.Compiled | RegexOptions.CultureInvariant
        ),
    };

    static readonly string[] NomeServidorStopTerms = new[]
    {
        "POLICIA FEDERAL",
        "DIRETORA DE GESTAO",
        "GESTAO DE PESSOAS",
        "MINISTERIO DA JUSTICA",
        "SEGURANCA PUBLICA",
        "QUADRO DE PESSOAL",
        "SERVICO DE MOBILIZACAO",
        "PORTARIA",
        "PROCESSO",
        "CLASSE ESPECIAL",
    };

    static void Main()
    {
        var driver = CreateConfiguredChromeDriver(TimeSpan.FromMinutes(4));
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(30));
        var shortWait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));

        string baseUrl = "https://in.gov.br";

        // Janela automática: ontem → hoje (ex.: em 20/02/2026 => 19/02/2026 a 20/02/2026)
        // Permite sobrescrever via variáveis de ambiente START_DATE e END_DATE (formato dd-MM-yyyy)
        var hoje = DateTime.Today;
        var dataInicial = Environment.GetEnvironmentVariable("START_DATE") ?? hoje.AddDays(-1).ToString("dd-MM-yyyy");
        var dataFinal = Environment.GetEnvironmentVariable("END_DATE") ?? hoje.ToString("dd-MM-yyyy");
        Console.WriteLine($"Usando período: {dataInicial} até {dataFinal} (env override se definido)");

        // Termos por cargo (iguais aos prints)
        var cargos = new Dictionary<string, string>
        {
            { "PERITO_CRIMINAL", "CRIMINAL FEDERAL" },
            { "ESCRIVAO",        "ESCRIVAO DE POLICIA FEDERAL" },
            { "ESCRIVA",         "ESCRIVA DE POLICIA FEDERAL" },
            { "AGENTE",          "AGENTE DE POLICIA FEDERAL" },
            { "DELEGADO",        "DELEGADO DE POLICIA FEDERAL" },
            { "PAPILOSCOPISTA",  "PAPILOSCOPISTA POLICIAL FEDERAL" },
        };

        var onlyCargo = (Environment.GetEnvironmentVariable("ONLY_CARGO") ?? string.Empty).Trim();
        if (!string.IsNullOrWhiteSpace(onlyCargo))
        {
            var cargoKeysSelecionados = string.Equals(onlyCargo, "ESCRIVAO", StringComparison.OrdinalIgnoreCase)
                ? new HashSet<string>(new[] { "ESCRIVAO", "ESCRIVA" }, StringComparer.OrdinalIgnoreCase)
                : new HashSet<string>(new[] { onlyCargo }, StringComparer.OrdinalIgnoreCase);

            cargos = cargos
                .Where(kv => cargoKeysSelecionados.Contains(kv.Key))
                .ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.OrdinalIgnoreCase);

            if (cargos.Count == 0)
            {
                Console.WriteLine($"⚠️ ONLY_CARGO='{onlyCargo}' não corresponde a nenhum cargo conhecido.");
                return;
            }
        }

        try
        {
            foreach (var cargo in cargos)
            {
                string nomeCargo = cargo.Key;
                string termoBusca = cargo.Value;

                // Query no formato solicitado: ddm__text__21040__texto_pt_BR-"TERMO"
                // Busca exata no DOU (com aspas), ex.: %22CRIMINAL+FEDERAL%22
                string termoQuery = $"\"{termoBusca}\"".Trim();
                string termoEscapado = Uri.EscapeDataString(termoQuery).Replace("%20", "+");

                // Usa publishFrom/publishTo conforme exemplo fornecido
                string urlConsulta =
                    $"https://in.gov.br/consulta/-/buscar/dou?q={termoEscapado}&s=todos&exactDate=personalizado&sortType=0&publishFrom={dataInicial}&publishTo={dataFinal}";

                Console.WriteLine($"\n🔎 Processando cargo: {nomeCargo}");
                Console.WriteLine($"URL: {urlConsulta}");

                var linksValidos = new ConcurrentDictionary<string, byte>(StringComparer.OrdinalIgnoreCase);
                var linksProcessados = new ConcurrentDictionary<string, byte>(StringComparer.OrdinalIgnoreCase);
                var linksValidosEmOrdem = new List<string>();
                var nomesServidorPorLink = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                ChromeDriver? contentDriver = null;
                try
                {
                    try
                    {
                        if (!NavigateToSearchPage(driver, wait, urlConsulta))
                        {
                            var caminhoArquivoVazio = Path.GetFullPath($"links_{nomeCargo}.txt");
                            File.WriteAllLines(caminhoArquivoVazio, Array.Empty<string>());
                            Console.WriteLine("ℹ️ Nenhum resultado encontrado. Pulando para o próximo cargo.");
                            Console.WriteLine($"📄 Arquivo salvo em: {caminhoArquivoVazio}");
                            continue;
                        }
                    }
                    catch (WebDriverException ex)
                    {
                        Console.WriteLine($"❌ Erro ao acessar URL para {nomeCargo}: {ex.Message}");
                        continue;
                    }

                    int currentPage = GetActivePageNumber(driver);
                    int totalPages = GetTotalPages(driver);

                    if (currentPage <= 0) currentPage = 1;
                    if (totalPages <= 0) totalPages = 1;

                    Console.WriteLine($"Página ativa inicial: {currentPage} | Total de páginas: {totalPages}");

                    for (int page = currentPage; page <= totalPages; page++)
                    {
                        Console.WriteLine($"\n🧿 Processando página {page}/{totalPages}...");

                        List<string> hrefs;
                        try
                        {
                            hrefs = GetResultadosHrefsWithRetry(
                                ref driver,
                                ref wait,
                                ref shortWait,
                                urlConsulta,
                                page,
                                totalPages,
                                baseUrl
                            );
                        }
                        catch (WebDriverException ex)
                        {
                            Console.WriteLine($"⚠️ Falha ao recuperar links da página {page}: {ex.Message}");
                            continue;
                        }

                        Console.WriteLine($"- {hrefs.Count} links encontrados nesta página");

                        foreach (var item in hrefs.Select((link, index) => (link, index: index + 1)))
                        {
                            var link = item.link;
                            if (!linksProcessados.TryAdd(link, 0))
                                continue;

                            try
                            {
                                Console.WriteLine($"  • Link {item.index}/{hrefs.Count}: {link}");
                                string texto = ReadContentTextFromUrl(link);
                                if (string.IsNullOrWhiteSpace(texto))
                                {
                                    Console.WriteLine($"  ◦ HTTP sem conteúdo ou timeout, tentando browser isolado: {link}");
                                    texto = ReadContentTextWithFallbackDriver(ref contentDriver, link);
                                }

                                if (string.IsNullOrWhiteSpace(texto))
                                {
                                    Console.WriteLine($"  ◦ Sem conteúdo após fallback: {link}");
                                    continue;
                                }

                                string textoNorm = NormalizeForMatch(texto);

                                // regras do print
                                bool contemPalavraChave = ContainsAny(textoNorm, TermosVacancia);

                                bool contemBloqueio = ContainsAny(textoNorm, TermosBloqueio);

                                if (contemPalavraChave && !contemBloqueio)
                                {
                                    if (linksValidos.TryAdd(link, 0))
                                    {
                                        linksValidosEmOrdem.Add(link);
                                        var nomeServidor = ExtractServidorNome(texto);
                                        if (!string.IsNullOrWhiteSpace(nomeServidor))
                                            nomesServidorPorLink[link] = nomeServidor;
                                        Console.WriteLine($"✅ Link salvo ({nomeCargo}): {link}");
                                    }
                                }
                            }
                            catch (Exception ex)
                            {
                                Console.WriteLine($"⚠️ Erro ao processar link {link}: {ex.Message}");
                            }
                        }

                    }

                    var linksFinais = DeduplicateLinksByServidor(linksValidosEmOrdem, nomesServidorPorLink);
                    var caminhoArquivo = Path.GetFullPath($"links_{nomeCargo}.txt");
                    File.WriteAllLines(caminhoArquivo, linksFinais.OrderBy(link => link));

                    Console.WriteLine($"\n✅ Finalizado para {nomeCargo}");
                    if (linksValidos.Count != linksFinais.Count)
                        Console.WriteLine($"🧹 Duplicados por nome removidos: {linksValidos.Count - linksFinais.Count}");
                    Console.WriteLine($"🔗 Total de links válidos: {linksFinais.Count}");
                    Console.WriteLine($"📄 Arquivo salvo em: {caminhoArquivo}");
                }
                finally
                {
                    DisposeDriver(contentDriver);
                }
            }

            Console.WriteLine("\n🎯 Todos os cargos processados com sucesso.");
        }
        finally
        {
            DisposeDriver(driver);
        }
    }

    // =========================
    // Helpers de paginação
    // =========================

    static int GetActivePageNumber(IWebDriver driver)
    {
        try
        {
            var activeBtn = driver.FindElement(By.CssSelector("ul.pagination li.page-item.active button.page-link"));
            if (int.TryParse(activeBtn.Text.Trim(), out int n))
                return n;
        }
        catch { /* ignora */ }

        return -1;
    }

    static int GetTotalPages(IWebDriver driver)
    {
        try
        {
            var btns = driver.FindElements(By.CssSelector("ul.pagination li.page-item button.page-link"))
                .Where(b => !string.IsNullOrEmpty(b.Text.Trim()) && int.TryParse(b.Text.Trim(), out _))
                .ToList();

            var nums = new List<int>();
            foreach (var b in btns)
            {
                var disabledAttr = b.GetAttribute("disabled");
                if (string.IsNullOrEmpty(disabledAttr))
                {
                    if (int.TryParse(b.Text.Trim(), out int n))
                        nums.Add(n);
                }
            }

            return nums.Count > 0 ? nums.Max() : 1;
        }
        catch
        {
            return 1;
        }
    }

    static void EnsureOnPage(IWebDriver driver, int page, WebDriverWait wait)
    {
        int active = GetActivePageNumber(driver);
        if (active == page && HasResults(driver)) return;

        try
        {
            ((IJavaScriptExecutor)driver)
                .ExecuteScript("if (typeof updatePage === 'function') updatePage(arguments[0]);", page);
        }
        catch { /* ignora */ }

        try
        {
            var btn = driver.FindElements(By.CssSelector($"ul.pagination li.page-item button#{page}btn"))
                .FirstOrDefault();

            if (btn == null)
            {
                btn = driver.FindElements(By.CssSelector($"ul.pagination li.page-item button#page{page}btn"))
                    .FirstOrDefault();
            }

            if (btn == null)
            {
                btn = driver.FindElements(By.CssSelector($"ul.pagination li.page-item#{page} button.page-link"))
                    .FirstOrDefault();
            }

            if (btn != null && btn.Displayed)
            {
                ScrollIntoView(driver, btn);
                try { btn.Click(); } catch { /* ignora */ }
            }
        }
        catch { /* ignora */ }

        try
        {
            wait.Until(_ =>
            {
                int act = GetActivePageNumber(driver);
                return act == page && HasResults(driver);
            });
        }
        catch { /* ignora */ }
    }

    // =========================
    // Coleta de resultados
    // =========================

    static bool HasResults(IWebDriver driver)
    {
        try
        {
            return CountResultadoAnchors(driver) > 0;
        }
        catch
        {
            return false;
        }
    }

    static bool HasNoResults(IWebDriver driver)
    {
        try
        {
            var body = driver.FindElements(By.TagName("body")).FirstOrDefault();
            var txt = (body?.Text ?? string.Empty).ToLowerInvariant();

            return txt.Contains("nenhum resultado")
                || txt.Contains("não foram encontrados resultados")
                || txt.Contains("nao foram encontrados resultados")
                || txt.Contains("0 resultados");
        }
        catch
        {
            return false;
        }
    }

    static List<string> GetResultadosHrefs(IWebDriver driver, string baseUrl)
    {
        var anchors = driver.FindElements(By.CssSelector("h5.title-marker a, a.title, a[href*='/web/dou/-/']"));

        // Fallback JS: em algumas páginas o markup muda e o seletor acima falha.
        if (anchors.Count == 0)
        {
            try
            {
                var raw = ((IJavaScriptExecutor)driver).ExecuteScript(@"
                    return Array.from(document.querySelectorAll('a[href*=""'/web/dou/-/'""]'))
                      .map(a => a.href || a.getAttribute('href'))
                      .filter(Boolean);
                ");

                if (raw is IEnumerable<object> jsArr)
                {
                    return jsArr
                        .Select(v => v?.ToString() ?? string.Empty)
                        .Where(h => !string.IsNullOrWhiteSpace(h))
                        .Select(h =>
                            h.StartsWith("http", StringComparison.OrdinalIgnoreCase)
                                ? h
                                : (baseUrl.TrimEnd('/') + "/" + h.TrimStart('/')))
                        .Select(NormalizeDouUrl)
                        .Where(h => h.Contains("/web/dou/-/", StringComparison.OrdinalIgnoreCase))
                        .Distinct(StringComparer.OrdinalIgnoreCase)
                        .ToList();
                }
            }
            catch { /* ignora */ }
        }

        var hrefs = anchors
            .Select(a => a.GetAttribute("href"))
            .Where(h => !string.IsNullOrWhiteSpace(h))
            .Select(h =>
                h.StartsWith("http", StringComparison.OrdinalIgnoreCase)
                    ? h
                    : (baseUrl.TrimEnd('/') + "/" + h.TrimStart('/')))
            .Select(NormalizeDouUrl)
            .Where(h => h.Contains("/web/dou/-/", StringComparison.OrdinalIgnoreCase))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        return hrefs;
    }

    static int CountResultadoAnchors(IWebDriver driver)
    {
        try
        {
            var els = driver.FindElements(By.CssSelector("h5.title-marker a, a.title, a[href*='/web/dou/-/']"));
            return els.Count;
        }
        catch { return 0; }
    }

    // =========================
    // Esperas / leitura de conteúdo
    // =========================

    static void WaitForReady(IWebDriver driver, int timeoutSeconds)
    {
        var js = (IJavaScriptExecutor)driver;
        var w = new WebDriverWait(driver, TimeSpan.FromSeconds(timeoutSeconds));

        w.Until(_ =>
        {
            try
            {
                return js.ExecuteScript("return document.readyState")?.ToString() == "complete";
            }
            catch
            {
                return false;
            }
        });
    }

    static bool WaitResultsPresent(IWebDriver driver, WebDriverWait wait)
    {
        try
        {
            wait.Until(d => HasResults(d) || HasNoResults(d));
        }
        catch (WebDriverTimeoutException)
        {
            // Se não achou resultados nem a mensagem explícita, trata como sem resultados
            // para não travar o processamento de outros cargos.
            return false;
        }

        return HasResults(driver);
    }

    static void WaitContentPresent(IWebDriver driver, WebDriverWait wait)
    {
        wait.Until(d =>
            d.FindElements(By.CssSelector("#materia, .materia, article, .texto-dou, .conteudo-materia, main")).Count > 0
            || d.FindElements(By.TagName("body")).Count > 0
        );
    }

    static string ReadContentText(IWebDriver driver)
    {
        try
        {
            var candidatos = new[]
            {
                "#materia", ".materia", "article", ".texto-dou", ".conteudo-materia", "main"
            };

            foreach (var sel in candidatos)
            {
                var els = driver.FindElements(By.CssSelector(sel));
                if (els.Count > 0)
                {
                    var txt = string.Join("\n\n", els.Select(e => e.Text ?? string.Empty));
                    if (!string.IsNullOrWhiteSpace(txt))
                        return txt;
                }
            }

            return driver.FindElement(By.TagName("body")).Text ?? string.Empty;
        }
        catch
        {
            try { return driver.PageSource ?? string.Empty; } catch { return string.Empty; }
        }
    }

    static ChromeDriver CreateConfiguredChromeDriver(TimeSpan pageLoadTimeout)
    {
        var driver = CreateChromeDriver();
        driver.Manage().Timeouts().PageLoad = pageLoadTimeout;
        return driver;
    }

    static void DisposeDriver(IWebDriver? driver)
    {
        if (driver == null)
            return;

        try { driver.Quit(); } catch { /* ignora */ }
        try { driver.Dispose(); } catch { /* ignora */ }
    }

    static bool NavigateToSearchPage(IWebDriver driver, WebDriverWait wait, string urlConsulta)
    {
        driver.Navigate().GoToUrl(urlConsulta);
        WaitForReady(driver, 30);
        DismissCookieBannerIfPresent(driver);
        return WaitResultsPresent(driver, wait);
    }

    static void RecreateMainDriver(
        ref ChromeDriver driver,
        ref WebDriverWait wait,
        ref WebDriverWait shortWait,
        string urlConsulta)
    {
        DisposeDriver(driver);
        driver = CreateConfiguredChromeDriver(TimeSpan.FromMinutes(4));
        wait = new WebDriverWait(driver, TimeSpan.FromSeconds(30));
        shortWait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
        NavigateToSearchPage(driver, wait, urlConsulta);
    }

    static List<string> GetResultadosHrefsWithRetry(
        ref ChromeDriver driver,
        ref WebDriverWait wait,
        ref WebDriverWait shortWait,
        string urlConsulta,
        int page,
        int totalPages,
        string baseUrl)
    {
        const int maxAttempts = 3;

        for (int attempt = 1; attempt <= maxAttempts; attempt++)
        {
            try
            {
                if (totalPages > 1)
                    EnsureOnPage(driver, page, shortWait);

                var hrefs = GetResultadosHrefs(driver, baseUrl);
                if (hrefs.Count == 0 && page > 1)
                {
                    // Fallback: algumas páginas perdem o seletor principal após navegação/back.
                    Thread.Sleep(250);
                    EnsureOnPage(driver, page, shortWait);
                    hrefs = GetResultadosHrefs(driver, baseUrl);
                }

                return hrefs;
            }
            catch (WebDriverException ex)
            {
                if (attempt == maxAttempts)
                    throw;

                Console.WriteLine(
                    $"⚠️ Sessão principal caiu na página {page}. Recriando navegador ({attempt + 1}/{maxAttempts}): {ex.Message}"
                );
                RecreateMainDriver(ref driver, ref wait, ref shortWait, urlConsulta);
            }
        }

        return new List<string>();
    }

    static HttpClient CreateHttpClient()
    {
        var handler = new HttpClientHandler
        {
            AutomaticDecompression =
                DecompressionMethods.GZip |
                DecompressionMethods.Deflate |
                DecompressionMethods.Brotli,
            MaxConnectionsPerServer = 8
        };

        var client = new HttpClient(handler)
        {
            Timeout = TimeSpan.FromSeconds(15)
        };
        client.DefaultRequestHeaders.UserAgent.ParseAdd(
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36"
        );
        client.DefaultRequestHeaders.AcceptLanguage.ParseAdd("pt-BR,pt;q=0.9,en;q=0.8");
        return client;
    }

    static string NormalizeDouUrl(string url)
    {
        if (string.IsNullOrWhiteSpace(url))
            return string.Empty;

        return url
            .Trim()
            .Replace("https://www.in.gov.br/", "https://in.gov.br/", StringComparison.OrdinalIgnoreCase)
            .Replace("http://www.in.gov.br/", "https://in.gov.br/", StringComparison.OrdinalIgnoreCase)
            .Replace("http://in.gov.br/", "https://in.gov.br/", StringComparison.OrdinalIgnoreCase);
    }

    static string ReadContentTextFromUrl(string url)
    {
        url = NormalizeDouUrl(url);

        const int maxAttempts = 3;

        for (int attempt = 1; attempt <= maxAttempts; attempt++)
        {
            try
            {
                using var response = Http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead).GetAwaiter().GetResult();
                response.EnsureSuccessStatusCode();

                using var stream = response.Content.ReadAsStreamAsync().GetAwaiter().GetResult();
                using var reader = new StreamReader(stream);
                var htmlBuilder = new StringBuilder();
                var buffer = new char[8192];

                while (htmlBuilder.Length < 300_000)
                {
                    int limite = Math.Min(buffer.Length, 300_000 - htmlBuilder.Length);
                    int lidos = reader.Read(buffer, 0, limite);
                    if (lidos <= 0)
                        break;

                    htmlBuilder.Append(buffer, 0, lidos);
                }

                var html = htmlBuilder.ToString();
                if (string.IsNullOrWhiteSpace(html))
                    continue;

                var semScript = Regex.Replace(
                    html,
                    "<(script|style)[^>]*>.*?</\\1>",
                    " ",
                    RegexOptions.IgnoreCase | RegexOptions.Singleline
                );
                var semTags = Regex.Replace(semScript, "<[^>]+>", " ");
                var decoded = WebUtility.HtmlDecode(semTags);
                var texto = Regex.Replace(decoded, "\\s+", " ").Trim();

                if (!string.IsNullOrWhiteSpace(texto))
                    return texto;
            }
            catch
            {
                // tenta novamente abaixo
            }

            if (attempt < maxAttempts)
                Thread.Sleep(500 * attempt);
        }

        return string.Empty;
    }

    static string ReadContentTextWithFallbackDriver(ref ChromeDriver? driver, string url)
    {
        url = NormalizeDouUrl(url);
        const int maxAttempts = 3;

        for (int attempt = 1; attempt <= maxAttempts; attempt++)
        {
            try
            {
                driver ??= CreateConfiguredChromeDriver(TimeSpan.FromSeconds(45));

                var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(20));
                driver.Navigate().GoToUrl(url);

                try
                {
                    WaitContentPresent(driver, wait);
                }
                catch
                {
                    // Em páginas lentas do IN.gov o renderer pode estourar o timeout
                    // mesmo com parte relevante do conteúdo já carregada.
                }

                var texto = ReadContentText(driver);
                if (!string.IsNullOrWhiteSpace(texto))
                    return texto;
            }
            catch
            {
                if (driver != null)
                {
                    try
                    {
                        var textoParcial = ReadContentText(driver);
                        if (!string.IsNullOrWhiteSpace(textoParcial))
                            return textoParcial;
                    }
                    catch
                    {
                        // ignora e tenta novamente abaixo
                    }
                }

                DisposeDriver(driver);
                driver = null;
            }

            if (attempt < maxAttempts)
            {
                Console.WriteLine($"  ◦ Retry browser isolado {attempt + 1}/{maxAttempts}: {url}");
                Thread.Sleep(750);
            }
        }

        return string.Empty;
    }

    static List<string> DeduplicateLinksByServidor(
        IEnumerable<string> orderedLinks,
        IReadOnlyDictionary<string, string> nomesServidorPorLink)
    {
        var linksFinais = new List<string>();
        var nomesVistos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var link in orderedLinks)
        {
            if (nomesServidorPorLink.TryGetValue(link, out var nomeServidor) && !string.IsNullOrWhiteSpace(nomeServidor))
            {
                var nomeKey = BuildServidorNomeKey(nomeServidor);
                if (!string.IsNullOrWhiteSpace(nomeKey) && !nomesVistos.Add(nomeKey))
                {
                    Console.WriteLine($"↺ Link descartado por nome repetido ({nomeServidor}): {link}");
                    continue;
                }
            }

            linksFinais.Add(link);
        }

        return linksFinais;
    }

    static string? ExtractServidorNome(string texto)
    {
        if (string.IsNullOrWhiteSpace(texto))
            return null;

        var textoCompacto = Regex.Replace(texto, "\\s+", " ").Trim();

        foreach (var pattern in NomeServidorPatterns)
        {
            foreach (Match match in pattern.Matches(textoCompacto))
            {
                var nome = NormalizePessoaNome(match.Groups["nome"].Value);
                if (IsPlausibleServidorNome(nome))
                    return nome;
            }
        }

        return null;
    }

    static string NormalizePessoaNome(string nome)
    {
        if (string.IsNullOrWhiteSpace(nome))
            return string.Empty;

        var cleaned = nome.Trim().Trim('"', '\'', '“', '”', ',', '.', ';', ':');
        cleaned = Regex.Replace(cleaned, "\\s+", " ");
        return cleaned.ToUpperInvariant();
    }

    static string BuildServidorNomeKey(string nome)
    {
        return Regex.Replace(NormalizeForMatch(nome), "\\s+", " ").Trim();
    }

    static bool IsPlausibleServidorNome(string nome)
    {
        if (string.IsNullOrWhiteSpace(nome))
            return false;

        var nomeKey = BuildServidorNomeKey(nome).ToUpperInvariant();
        if (nomeKey.Length < 8 || nomeKey.Length > 120)
            return false;

        var parts = nomeKey.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length < 2 || parts.Length > 8)
            return false;

        if (NomeServidorStopTerms.Any(term => nomeKey.Contains(term)))
            return false;

        return parts.All(part => part.All(ch => char.IsLetter(ch) || ch == '\'' || ch == '-'));
    }

    static string NormalizeForMatch(string value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return string.Empty;

        var formD = value.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(formD.Length);

        foreach (char ch in formD)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark)
                continue;
            sb.Append(char.ToLowerInvariant(ch));
        }

        return sb.ToString().Normalize(NormalizationForm.FormC);
    }

    static bool ContainsAny(string text, IEnumerable<string> terms)
    {
        if (string.IsNullOrEmpty(text))
            return false;

        foreach (var term in terms)
        {
            var normalizedTerm = NormalizeForMatch(term);
            if (!string.IsNullOrWhiteSpace(normalizedTerm) && text.Contains(normalizedTerm))
                return true;
        }

        return false;
    }

    // =========================
    // Cookie banner + scroll
    // =========================

    static void DismissCookieBannerIfPresent(IWebDriver driver)
    {
        try
        {
            var seletores = new[]
            {
                "#onetrust-accept-btn-handler",
                "button#onetrust-accept-btn-handler",
                "button[aria-label='Aceitar todos os cookies']",
                "button.cookie-accept",
                ".ot-sdk-container .accept-btn",
                "button#accept-cookies"
            };

            foreach (var s in seletores)
            {
                var btns = driver.FindElements(By.CssSelector(s))
                    .Where(b => b.Displayed && b.Enabled)
                    .ToList();

                if (btns.Count > 0)
                {
                    ScrollIntoView(driver, btns[0]);
                    ((IJavaScriptExecutor)driver).ExecuteScript("arguments[0].click();", btns[0]);
                    Thread.Sleep(120);
                    break;
                }
            }
        }
        catch { /* ignora */ }
    }

    static void ScrollIntoView(IWebDriver driver, IWebElement el)
    {
        try
        {
            ((IJavaScriptExecutor)driver).ExecuteScript("arguments[0].scrollIntoView({block:'center'});", el);
        }
        catch { /* ignora */ }
    }

    static ChromeDriver CreateChromeDriver()
    {
        var options = new ChromeOptions
        {
            PageLoadStrategy = PageLoadStrategy.Eager
        };
        options.AddArgument("--start-maximized");
        options.AddArgument("--disable-dev-shm-usage");
        options.AddArgument("--no-sandbox");
        options.AddArgument("--disable-background-networking");
        options.AddArgument("--disable-background-timer-throttling");
        options.AddArgument("--disable-renderer-backgrounding");
        options.AddArgument("--disable-features=BackForwardCache,OptimizationHints,Translate");

        var service = ChromeDriverService.CreateDefaultService();
        return new ChromeDriver(service, options, TimeSpan.FromMinutes(4));
    }
}
