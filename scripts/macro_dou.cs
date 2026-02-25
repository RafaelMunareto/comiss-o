// Program.cs
// Requisitos (NuGet):
// - Selenium.WebDriver
// - Selenium.WebDriver.ChromeDriver
// - Selenium.Support

using OpenQA.Selenium;
using OpenQA.Selenium.Chrome;
using OpenQA.Selenium.Support.UI;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;

class Program
{
    static void Main()
    {
        var options = new ChromeOptions();
        options.AddArgument("--start-maximized");

        using var driver = new ChromeDriver(options);
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(30));
        var shortWait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));

        string baseUrl = "https://www.in.gov.br";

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
                $"https://www.in.gov.br/consulta/-/buscar/dou?q={termoEscapado}&s=todos&exactDate=personalizado&sortType=0&publishFrom={dataInicial}&publishTo={dataFinal}";

            Console.WriteLine($"\n🔎 Processando cargo: {nomeCargo}");
            Console.WriteLine($"URL: {urlConsulta}");

            var linksValidos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var linksProcessados = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            try
            {
                driver.Navigate().GoToUrl(urlConsulta);
                WaitForReady(driver, 30);
                DismissCookieBannerIfPresent(driver);
                bool hasResults = WaitResultsPresent(driver, wait);
                if (!hasResults)
                {
                    var caminhoArquivoVazio = Path.GetFullPath($"links_{nomeCargo}.txt");
                    File.WriteAllLines(caminhoArquivoVazio, linksValidos);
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
                if (totalPages > 1)
                    EnsureOnPage(driver, page, shortWait);

                Console.WriteLine($"\n🧿 Processando página {page}/{totalPages}...");

                var hrefs = GetResultadosHrefs(driver, baseUrl);
                Console.WriteLine($"- {hrefs.Count} links encontrados nesta página");

                foreach (var link in hrefs)
                {
                    if (linksProcessados.Contains(link)) continue;
                    linksProcessados.Add(link);

                    try
                    {
                        driver.Navigate().GoToUrl(link);
                        WaitForReady(driver, 30);
                        WaitContentPresent(driver, shortWait);

                        string texto = ReadContentText(driver).ToLowerInvariant();

                        // regras do print
                        bool contemPalavraChave =
                            texto.Contains("aposent") ||
                            texto.Contains("exonera") ||
                            texto.Contains("demit") ||
                            texto.Contains("vago");

                        bool contemBloqueio =
                            texto.Contains("suspender") ||
                            texto.Contains("pensão");

                        if (contemPalavraChave && !contemBloqueio)
                        {
                            if (linksValidos.Add(link))
                                Console.WriteLine($"✅ Link salvo ({nomeCargo}): {link}");
                        }

                        driver.Navigate().Back();
                        WaitForReady(driver, 30);

                        if (totalPages > 1)
                            EnsureOnPage(driver, page, shortWait);

                        Thread.Sleep(120);
                    }
                    catch (Exception ex)
                    {
                        Console.WriteLine($"⚠️ Erro ao processar link {link}: {ex.Message}");
                        try
                        {
                            driver.Navigate().Back();
                            WaitForReady(driver, 15);
                            if (totalPages > 1)
                                EnsureOnPage(driver, page, shortWait);
                        }
                        catch { /* ignora */ }
                    }
                }
            }

            var caminhoArquivo = Path.GetFullPath($"links_{nomeCargo}.txt");
            File.WriteAllLines(caminhoArquivo, linksValidos);

            Console.WriteLine($"\n✅ Finalizado para {nomeCargo}");
            Console.WriteLine($"🔗 Total de links válidos: {linksValidos.Count}");
            Console.WriteLine($"📄 Arquivo salvo em: {caminhoArquivo}");
        }

        Console.WriteLine("\n🎯 Todos os cargos processados com sucesso.");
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
            var btn = driver.FindElements(By.CssSelector($"ul.pagination li.page-item button#page{page}btn"))
                .FirstOrDefault();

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
            return driver.FindElements(By.CssSelector("h5.title-marker a")).Count > 0
                || driver.FindElements(By.CssSelector("a.title")).Count > 0;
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
        var anchors = driver.FindElements(By.CssSelector("h5.title-marker a"));
        if (anchors.Count == 0)
            anchors = driver.FindElements(By.CssSelector("a.title"));

        var hrefs = anchors
            .Select(a => a.GetAttribute("href"))
            .Where(h => !string.IsNullOrWhiteSpace(h))
            .Select(h =>
                h.StartsWith("http", StringComparison.OrdinalIgnoreCase)
                    ? h
                    : (baseUrl.TrimEnd('/') + "/" + h.TrimStart('/')))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        return hrefs;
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
}
