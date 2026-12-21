using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using Forms = System.Windows.Forms;
using System.Windows.Input;
using System.Windows.Media.Animation;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;
using WpfMessageBox = System.Windows.MessageBox;

namespace EvaluaPro.AppHost;

public partial class MainWindow : Window
{
    private static readonly HttpClient HttpClient = new() { Timeout = TimeSpan.FromSeconds(2) };
    // /api/install performs filesystem and process-identity checks during cold
    // start; allow a bounded grace period on slower machines/CI runners.
    private static readonly HttpClient DashboardIdentityHttpClient = new() { Timeout = TimeSpan.FromSeconds(10) };
    private readonly SemaphoreSlim startupSemaphore = new(1, 1);
    private Process? dashboardProcess;
    private DateTime? dashboardProcessStartTimeUtc;
    private bool isStopping;
    private bool closePromptPending;
    private bool closeAuthorized;
    private bool shutdownCompleted;
    private bool hasSuccessfulUiNavigation;
    private string appRoot = string.Empty;
    private const int DashboardPortFallback = 4519;
    private static readonly TimeSpan ServiceStartupTimeout = TimeSpan.FromSeconds(60);
    private const string GoogleDesktopClientId = "1088901330711-al2jgfs5njms9oq7vgkv9r408vbs8g00.apps.googleusercontent.com";
    public MainWindow()
    {
        InitializeComponent();
        ConfigureInitialWindowBounds();
        if (!App.IsInstallerHubInvocation)
        {
            trayIcon = new NativeTrayIcon(OpenFromTray, ExitFromTray);
            Closed += (_, _) => trayIcon?.Dispose();
            System.Windows.Application.Current.SessionEnding += (_, _) => exitRequested = true;
        }
        Loaded += MainWindow_Loaded;
        Closing += MainWindow_Closing;
    }

    private void ConfigureInitialWindowBounds()
    {
        // Cubre el marco de acceso sin ocupar innecesariamente toda la pantalla.
        // El ancho conserva presencia visual; la altura queda acotada al contenido inicial.
        var workArea = SystemParameters.WorkArea;
        Width = Math.Max(MinWidth, Math.Min(workArea.Width, Math.Floor(workArea.Width * 0.90)));
        Height = Math.Max(MinHeight, Math.Min(workArea.Height, Math.Floor(Math.Min(workArea.Height * 0.92, 1040))));
        Left = workArea.Left + Math.Max(0, (workArea.Width - Width) / 2);
        Top = workArea.Top + Math.Max(0, (workArea.Height - Height) / 2);
    }

    private async void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        if (App.IsInstallerHubInvocation)
        {
            ShowInTaskbar = false;
            Hide();
            await OpenInstallerHubFromShortcutAsync();
            closeAuthorized = true;
            Close();
            return;
        }

        await StartApplicationFlowAsync();
        if (App.IsTrayStartupInvocation && ErrorOverlay.Visibility != Visibility.Visible)
        {
            ShowInTaskbar = false;
            Hide();
            WriteStartupDiagnostic("Inicio automático listo; la ventana quedó en la bandeja.");
        }
    }

    private async Task OpenInstallerHubFromShortcutAsync()
    {
        string? installedHubPath = null;
        try
        {
            ResolveAppRoot();
            installedHubPath = TryResolveHubPathForLaunch();

            using var client = new HttpClient(new HttpClientHandler { AllowAutoRedirect = true })
            {
                Timeout = TimeSpan.FromSeconds(25)
            };
            client.DefaultRequestHeaders.UserAgent.ParseAdd("EvaluaPro-AppHost");
            client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
            using var response = await client.GetAsync(
                "https://api.github.com/repos/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/latest",
                HttpCompletionOption.ResponseHeadersRead);
            response.EnsureSuccessStatusCode();
            using var releaseJson = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync());
            var release = releaseJson.RootElement;
            var tag = release.TryGetProperty("tag_name", out var tagElement)
                ? tagElement.GetString() ?? string.Empty
                : string.Empty;
            if (!TryParseHubReleaseTag(tag, out var releaseVersion) ||
                (release.TryGetProperty("draft", out var draft) && draft.GetBoolean()) ||
                (release.TryGetProperty("prerelease", out var prerelease) && prerelease.GetBoolean()))
            {
                throw new InvalidOperationException("GitHub no devolvió una release estable válida para el Hub.");
            }

            var releaseUrl = release.TryGetProperty("html_url", out var htmlElement)
                ? htmlElement.GetString() ?? string.Empty
                : string.Empty;
            if (!string.Equals(
                    releaseUrl,
                    $"https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/{tag}",
                    StringComparison.Ordinal))
            {
                throw new InvalidOperationException("La release no pertenece al repositorio oficial de EvaluaPro.");
            }

            var installedHubVersion = installedHubPath is null ? null : ReadTrustedHubVersion(installedHubPath);
            if (installedHubPath is null || installedHubVersion is null || releaseVersion > installedHubVersion)
            {
                var openedUpdate = await DownloadAndOpenLatestInstallerHubAsync(releaseVersion.ToString(3));
                if (openedUpdate) return;
                if (installedHubPath is null) return;
            }

            LaunchVerifiedInstallerHub(installedHubPath);
        }
        catch (Exception ex)
        {
            WriteStartupDiagnostic($"No se pudo comprobar la versión estable del Hub: {ex.GetType().Name}: {ex.Message}");
            var fallbackPath = installedHubPath;
            if (string.IsNullOrWhiteSpace(fallbackPath))
            {
                try { fallbackPath = ResolveHubPathForLaunch(); }
                catch (Exception resolveException)
                {
                    WriteStartupDiagnostic($"No se pudo resolver el Hub instalado: {resolveException.GetType().Name}.");
                }
            }

            if (!string.IsNullOrWhiteSpace(fallbackPath) && File.Exists(fallbackPath) && IsTrustedInstallerHub(fallbackPath))
            {
                WpfMessageBox.Show(
                    "No se pudo comprobar si hay una actualización. Se abrirá el Installer Hub instalado; no se modificó la instalación.",
                    "EvaluaPro · Comprobación no disponible",
                    MessageBoxButton.OK,
                    MessageBoxImage.Warning);
                LaunchVerifiedInstallerHub(fallbackPath);
                return;
            }

            var releasePageOpened = TryOpenOfficialReleasesPage();
            WpfMessageBox.Show(
                releasePageOpened
                    ? "No se encontró un Installer Hub oficial instalado y no se pudo consultar la última versión. Se abrió la página oficial de descargas para que puedas instalarlo."
                    : "No se encontró un Installer Hub oficial instalado y no se pudo consultar la última versión. Conéctate a Internet y abre la página oficial: https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/latest",
                "EvaluaPro · Hub no disponible",
                MessageBoxButton.OK,
                MessageBoxImage.Error);
        }
    }

    private static bool TryParseHubReleaseTag(string tag, out Version version)
    {
        version = new Version(0, 0, 0);
        var match = Regex.Match(tag, @"^(?:hub-)?v?(?<version>\d+\.\d+\.\d+)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        if (!match.Success || !Version.TryParse(match.Groups["version"].Value, out var parsed) || parsed is null)
            return false;
        version = parsed;
        return true;
    }

    private static bool TryOpenOfficialReleasesPage()
    {
        try
        {
            using var process = Process.Start(new ProcessStartInfo
            {
                FileName = "https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/latest",
                UseShellExecute = true
            });
            return process is not null;
        }
        catch { return false; }
    }

    private string ResolveHubPathForLaunch()
    {
        var candidates = new List<string>();
        candidates.AddRange(GetTrustedStagedHubPaths());
        foreach (var manifestPath in new[]
        {
            Path.Combine(appRoot, "dist", "installer", "installer-local-paths.json"),
            Path.Combine(appRoot, "dist", "installer", "_internal", "installer-local-paths.json"),
            Path.Combine(appRoot, "config", "installer-local-paths.json"),
            Path.Combine(appRoot, "installer", "installer-local-paths.json")
        })
        {
            if (!File.Exists(manifestPath)) continue;
            try
            {
                using var manifest = JsonDocument.Parse(File.ReadAllText(manifestPath));
                var root = manifest.RootElement;
                foreach (var candidate in EnumerateHubManifestPaths(root))
                {
                    if (Path.IsPathFullyQualified(candidate) && File.Exists(candidate)) candidates.Add(candidate);
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
            {
                WriteStartupDiagnostic($"Se omitió un manifiesto local de Hub inválido: {Path.GetFileName(manifestPath)} ({ex.GetType().Name}).");
            }
        }

        candidates.AddRange(EnumerateInstalledHubPaths());
        foreach (var candidate in candidates.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            if (!Path.IsPathFullyQualified(candidate) || !File.Exists(candidate)) continue;
            var fullPath = Path.GetFullPath(candidate);
            if (IsTrustedInstallerHub(fullPath)) return fullPath;
            WriteStartupDiagnostic($"Se omitió un candidato de Hub sin confianza: {Path.GetFileName(fullPath)}.");
        }

        throw new InvalidOperationException("No se encontró un Installer Hub existente que coincida con firma o SHA-256 oficial registrado.");
    }

    private static string TrustedHubRecordPath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "EvaluaPro", "trusted-hub-bundle.json");

    private static IReadOnlyList<string> TrustedHubRecordPaths => new[]
    {
        TrustedHubRecordPath,
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "EvaluaPro", "installer-hub", "trusted-bundle.json")
    };

    private static bool TryReadTrustedHubRecord(string recordPath, out string sha256, out Version? version)
    {
        sha256 = string.Empty;
        version = null;
        try
        {
            using var record = JsonDocument.Parse(File.ReadAllText(recordPath));
            var root = record.RootElement;
            if (!root.TryGetProperty("repository", out var repository) || repository.ValueKind != JsonValueKind.String ||
                repository.GetString() != "Dtcsrni/EvaluaPro_Sistema_Universitario" ||
                !root.TryGetProperty("sha256", out var hash) || hash.ValueKind != JsonValueKind.String)
                return false;

            var candidateHash = hash.GetString() ?? string.Empty;
            if (candidateHash.Length != 64 || !candidateHash.All(Uri.IsHexDigit)) return false;
            sha256 = candidateHash;
            version = root.TryGetProperty("version", out var versionElement) &&
                versionElement.ValueKind == JsonValueKind.String &&
                Version.TryParse(versionElement.GetString(), out var parsedVersion) && parsedVersion.Build >= 0
                    ? parsedVersion
                    : null;
            return true;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            return false;
        }
    }

    private static IReadOnlyList<string> GetTrustedStagedHubPaths()
    {
        var candidates = new List<string>();
        var updateRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "EvaluaProInstaller", "installer-hub", "updates");
        foreach (var recordPath in TrustedHubRecordPaths)
        {
            if (!TryReadTrustedHubRecord(recordPath, out var sha256, out var version) || version is null) continue;
            var canonicalVersion = version.ToString(3);
            var candidate = Path.Combine(updateRoot, canonicalVersion,
                $"EvaluaPro-InstallerHub-docente-local-v{canonicalVersion}.exe");
            if (File.Exists(candidate) && HashMatches(candidate, sha256)) candidates.Add(candidate);
        }
        return candidates;
    }

    private static void RegisterTrustedInstallerHub(string path, Version version, string expectedHash)
    {
        if (!HashMatches(path, expectedHash))
            throw new InvalidOperationException("El Installer Hub no coincide con el SHA-256 oficial de la release.");
        var recordPath = TrustedHubRecordPath;
        Directory.CreateDirectory(Path.GetDirectoryName(recordPath)!);
        var temporaryPath = recordPath + "." + Environment.ProcessId + "." + Guid.NewGuid().ToString("N") + ".tmp";
        var record = "{\"repository\":\"Dtcsrni/EvaluaPro_Sistema_Universitario\",\"version\":\"" +
            version.ToString(3) + "\",\"sha256\":\"" + expectedHash + "\",\"registeredAtUtc\":\"" +
            DateTimeOffset.UtcNow.ToString("O") + "\"}";
        File.WriteAllText(temporaryPath, record);
        File.Move(temporaryPath, recordPath, overwrite: true);
    }

    private static bool IsTrustedInstallerHub(string path)
    {
        if (VerifyAuthenticode(path)) return true;
        foreach (var recordPath in TrustedHubRecordPaths)
        {
            if (TryReadTrustedHubRecord(recordPath, out var sha256, out _) && HashMatches(path, sha256)) return true;
        }
        return false;
    }

    private static Version? ReadTrustedHubVersion(string path)
    {
        foreach (var recordPath in TrustedHubRecordPaths)
        {
            if (TryReadTrustedHubRecord(recordPath, out var sha256, out var version) &&
                version is not null && HashMatches(path, sha256)) return version;
        }
        return null;
    }

    private string? TryResolveHubPathForLaunch()
    {
        try
        {
            var path = ResolveHubPathForLaunch();
            if (IsTrustedInstallerHub(path)) return path;
            WriteStartupDiagnostic("El bundle de Installer Hub encontrado no tiene firma Authenticode válida ni coincide con un SHA-256 oficial registrado.");
            return null;
        }
        catch (InvalidOperationException ex)
        {
            WriteStartupDiagnostic($"No hay un Installer Hub registrado disponible: {ex.Message}");
            return null;
        }
    }

    private static IEnumerable<string> EnumerateHubManifestPaths(JsonElement root)
    {
        if (root.TryGetProperty("recommendedHubExecutablePath", out var recommendedPath) &&
            recommendedPath.ValueKind == JsonValueKind.String)
            yield return recommendedPath.GetString() ?? string.Empty;

        if (root.TryGetProperty("recommended", out var recommended) &&
            recommended.TryGetProperty("bundlePublicPath", out var recommendedBundle) &&
            recommendedBundle.ValueKind == JsonValueKind.String)
            yield return recommendedBundle.GetString() ?? string.Empty;

        if (root.TryGetProperty("artifacts", out var artifacts) && artifacts.ValueKind == JsonValueKind.Array)
        {
            foreach (var artifact in artifacts.EnumerateArray())
            {
                if (artifact.TryGetProperty("bundlePublicPath", out var bundlePath) && bundlePath.ValueKind == JsonValueKind.String)
                    yield return bundlePath.GetString() ?? string.Empty;
            }
        }
    }

    private static void LaunchVerifiedInstallerHub(string hubPath)
    {
        if (!Path.IsPathFullyQualified(hubPath) || !File.Exists(hubPath) || !IsTrustedInstallerHub(hubPath))
            throw new InvalidOperationException("No se ejecutará un Installer Hub ausente o sin firma/hash oficial válido.");

        var process = Process.Start(new ProcessStartInfo
        {
            FileName = hubPath,
            WorkingDirectory = Path.GetDirectoryName(hubPath) ?? AppDomain.CurrentDomain.BaseDirectory,
            UseShellExecute = true
        });
        if (process is null) throw new InvalidOperationException("Windows no pudo iniciar el Installer Hub verificado.");
        process.Dispose();
    }

    internal async Task StartApplicationFlowAsync()
    {
        if (!await startupSemaphore.WaitAsync(0))
        {
            WriteStartupDiagnostic("Se ignoró un segundo intento mientras el ciclo de inicio ya estaba activo.");
            return;
        }

        try
        {
            await StartApplicationFlowCoreAsync();
        }
        finally
        {
            startupSemaphore.Release();
        }
    }

    private async Task StartApplicationFlowCoreAsync()
    {
        var uiAlreadyLoaded = hasSuccessfulUiNavigation;
        if (!uiAlreadyLoaded)
        {
            SplashOverlay.Visibility = Visibility.Visible;
            ErrorOverlay.Visibility = Visibility.Collapsed;
            SplashStatusTextBlock.Text = "Comprobando los servicios locales…";
        }

        try
        {
            ResolveAppRoot();
            var isReady = await EnsureBackendRunningAsync();
            if (!isReady)
            {
                WriteStartupDiagnostic("El servicio local no alcanzó salud web/API dentro del tiempo límite.");
                ShowError("INICIO-01", "Los servicios locales no están listos",
                    "Espera unos segundos y vuelve a intentarlo. Si el problema continúa, comprueba si hay otra instancia abierta.");
                return;
            }

            if (hasSuccessfulUiNavigation)
            {
                ErrorOverlay.Visibility = Visibility.Collapsed;
                return;
            }

            SplashStatusTextBlock.Text = "Abriendo el espacio docente…";

            var envOptions = new CoreWebView2EnvironmentOptions
            {
                AllowSingleSignOnUsingOSPrimaryAccount = true
            };
            var userDataFolder = ResolveWebView2UserDataFolder();
            
            var webViewEnvironment = await CoreWebView2Environment.CreateAsync(null, userDataFolder, envOptions);
            await AppWebView.EnsureCoreWebView2Async(webViewEnvironment);

            AppWebView.CoreWebView2.Settings.IsStatusBarEnabled = false;
            AppWebView.CoreWebView2.Settings.AreDevToolsEnabled = Environment.GetEnvironmentVariable("EVALUAPRO_DEBUG") == "1";
            AppWebView.CoreWebView2.Settings.IsZoomControlEnabled = true;
            AppWebView.CoreWebView2.WebMessageReceived -= AppWebView_WebMessageReceived;
            AppWebView.CoreWebView2.WebMessageReceived += AppWebView_WebMessageReceived;

            AppWebView.NavigationCompleted -= AppWebView_NavigationCompleted;
            AppWebView.NavigationCompleted += AppWebView_NavigationCompleted;
            AppWebView.Source = new Uri("http://127.0.0.1:4173/");
        }
        catch (Exception ex)
        {
            WriteStartupDiagnostic($"INICIO-02 {ex.GetType().Name} (0x{ex.HResult:X8})");
            ShowError("INICIO-02", "No se pudo abrir la ventana",
                "Vuelve a intentar el inicio. Si el problema continúa, abre el instalador de Xadiva Pro y elige Reparar.");
        }
    }

    private static string ResolveWebView2UserDataFolder()
    {
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var stableProfile = Path.Combine(localAppData, "EvaluaPro-UserData", "webview2-profile");
        if (Directory.Exists(stableProfile)) return stableProfile;

        return Path.Combine(localAppData, "EvaluaPro", "webview2-profile");
    }

    private void AppWebView_NavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        AppWebView.NavigationCompleted -= AppWebView_NavigationCompleted;
        hasSuccessfulUiNavigation = e.IsSuccess && AppWebView.Source is not null;

        if (e.IsSuccess)
        {
            AppWebView.Visibility = Visibility.Visible;
            var fadeOut = new DoubleAnimation(1.0, 0.0, TimeSpan.FromMilliseconds(300));
            fadeOut.Completed += (_, _) => SplashOverlay.Visibility = Visibility.Collapsed;
            SplashOverlay.BeginAnimation(OpacityProperty, fadeOut);
            if (App.IsTrayStartupInvocation && System.Windows.Application.Current is App app)
                app.EnterTrayMode(this);
        }
        else
        {
            WriteStartupDiagnostic($"INICIO-03 WebView2 {e.WebErrorStatus}");
            ShowError("INICIO-03", "No se pudo cargar la vista docente",
                "La ventana perdió la conexión con el servicio local. Reintenta para volver a comprobar la conexión.");
        }
    }

    private void ResolveAppRoot()
    {
        var baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
        var canonicalRoot = ResolveCanonicalInstallRoot();
        if (!string.IsNullOrWhiteSpace(canonicalRoot) && !PathsEqual(baseDir, canonicalRoot))
        {
            appRoot = canonicalRoot;
            WriteStartupDiagnostic($"Se ignoró una copia no canónica: base='{baseDir}', canónica='{appRoot}'.");
            return;
        }

        var candidates = new[]
        {
            baseDir,
            Path.GetFullPath(Path.Combine(baseDir, "..")),
            Path.GetFullPath(Path.Combine(baseDir, "..", "..")),
            Path.GetFullPath(Path.Combine(baseDir, "..", "..", "..")),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EvaluaPro")
        };

        foreach (var dir in candidates)
        {
            if (File.Exists(Path.Combine(dir, "scripts", "start-docente-native.mjs")))
            {
                appRoot = dir;
                return;
            }
        }

        appRoot = baseDir;
        WriteStartupDiagnostic($"No se encontró un payload completo; se usará baseDir='{appRoot}'.");
    }

    private static string? ResolveCanonicalInstallRoot()
    {
        var appBase = AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        var profile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var profileRoot = string.IsNullOrWhiteSpace(profile)
            ? string.Empty
            : Path.Combine(profile, "AppData", "Local", "EvaluaPro");
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var localRoot = string.IsNullOrWhiteSpace(localAppData)
            ? string.Empty
            : Path.Combine(localAppData, "EvaluaPro");
        var manifestCandidates = new[]
        {
            string.IsNullOrWhiteSpace(profileRoot) ? string.Empty : Path.Combine(profileRoot, "logs", "installation.manifest.json"),
            string.IsNullOrWhiteSpace(localRoot) ? string.Empty : Path.Combine(localRoot, "logs", "installation.manifest.json"),
            Path.Combine(appBase, "logs", "installation.manifest.json")
        }.Distinct(StringComparer.OrdinalIgnoreCase);

        foreach (var manifestPath in manifestCandidates)
        {
            try
            {
                if (!File.Exists(manifestPath)) continue;
                using var manifest = JsonDocument.Parse(File.ReadAllText(manifestPath));
                if (!manifest.RootElement.TryGetProperty("installation", out var installation) ||
                    !installation.TryGetProperty("root", out var rootElement) ||
                    rootElement.ValueKind != JsonValueKind.String)
                    continue;

                var declaredRoot = rootElement.GetString();
                if (string.IsNullOrWhiteSpace(declaredRoot) || !Path.IsPathFullyQualified(declaredRoot)) continue;
                var normalizedRoot = Path.GetFullPath(declaredRoot);
                if (HasNativePayload(normalizedRoot)) return normalizedRoot;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or ArgumentException)
            {
                // An unreadable local manifest is not authority for the runtime root.
            }
        }

        if (HasNativePayload(profileRoot)) return Path.GetFullPath(profileRoot);

        return HasNativePayload(localRoot) ? Path.GetFullPath(localRoot) : null;
    }

    private static bool HasNativePayload(string root)
    {
        return File.Exists(Path.Combine(root, "scripts", "start-docente-native.mjs")) &&
               File.Exists(Path.Combine(root, "scripts", "launcher-dashboard.mjs"));
    }

    private static bool PathsEqual(string left, string right)
    {
        return string.Equals(
            Path.GetFullPath(left).TrimEnd(Path.DirectorySeparatorChar),
            Path.GetFullPath(right).TrimEnd(Path.DirectorySeparatorChar),
            StringComparison.OrdinalIgnoreCase);
    }

    private void WriteStartupDiagnostic(string message)
    {
        try
        {
            var logDir = Path.Combine(appRoot, "logs");
            Directory.CreateDirectory(logDir);
            var logPath = Path.Combine(logDir, "app-host.log");
            File.AppendAllText(logPath, $"[{DateTimeOffset.Now:O}] {message}{Environment.NewLine}");
        }
        catch
        {
            Debug.WriteLine(message);
        }
    }

    private async Task<bool> EnsureBackendRunningAsync()
    {
        const string webHealthUrl = "http://127.0.0.1:4173/";
        const string apiHealthUrl = "http://127.0.0.1:4000/api/salud";
        var dashboardPort = ReadDashboardPort();
        WriteStartupDiagnostic($"Validando servicios: root='{appRoot}', dashboardPort={dashboardPort}.");

        // La ventana puede abrirse mientras el dashboard y la API ya responden
        // (por ejemplo, tras un cierre anormal anterior). Adoptar únicamente
        // el dashboard cuya identidad coincide con esta instalación permite
        // cerrar su árbol al salir sin tocar procesos ajenos.
        await TryAdoptDashboardAsync(dashboardPort);

        // La ventana solo se considera lista cuando web y API responden. Una
        // página estática viva no garantiza que las operaciones funcionen.
        if (await ServicesRespondAsync(webHealthUrl, apiHealthUrl))
        {
            if (dashboardProcess != null && await VerifyDashboardIdentityAsync(dashboardProcess, dashboardPort)) return true;
            WriteStartupDiagnostic("Web/API responden sin identidad de dashboard verificada; no se adoptan ni se inicia sobre esos puertos.");
            return false;
        }

        // Si el dashboard ya existe, pídele reconciliar su supervisor en vez
        // de abrir otra instancia. Esto recupera una API caída conservando
        // singleton y evitando colisiones de puertos.
        var dashboardUrl = $"http://127.0.0.1:{dashboardPort}";
        if (dashboardProcess != null && await ProbePortAsync(dashboardUrl))
        {
            if (!await VerifyDashboardIdentityAsync(dashboardProcess, dashboardPort))
            {
                WriteStartupDiagnostic("El puerto dashboard responde con identidad distinta; se aborta la reconciliación.");
                return false;
            }
            SplashStatusTextBlock.Text = "Restableciendo los servicios locales…";
            await RequestDashboardReconcileAsync(dashboardUrl);
        }
        else
        {
            SplashStatusTextBlock.Text = "Iniciando los servicios locales…";
            StartDashboard();
        }

        // El primer arranque puede ejecutar el smoke OMR y levantar SQLite;
        // mantener un límite finito evita falsos negativos sin esperar indefinidamente.
        using var cts = new CancellationTokenSource(ServiceStartupTimeout);
        while (!cts.IsCancellationRequested)
        {
            if (await ServicesRespondAsync(webHealthUrl, apiHealthUrl) &&
                dashboardProcess != null && await VerifyDashboardIdentityAsync(dashboardProcess, dashboardPort))
            {
                return true;
            }
            await Task.Delay(300);
        }

        WriteStartupDiagnostic("Timeout esperando web/API locales.");
        return false;
    }

    private void StartDashboard()
    {
        // Localizar Node únicamente cuando no existe un dashboard operativo.
        var nodeExe = Path.Combine(appRoot, "runtime", "node", "node.exe");
        if (!File.Exists(nodeExe))
        {
            WriteStartupDiagnostic($"Runtime Node embebido ausente; se rechaza usar un Node global: {nodeExe}");
            return;
        }

        var dashboardScript = Path.Combine(appRoot, "scripts", "launcher-dashboard.mjs");
        WriteStartupDiagnostic($"Iniciando dashboard: node='{nodeExe}', script='{dashboardScript}', cwd='{appRoot}'.");

        try
        {
            if (File.Exists(dashboardScript))
            {
                var psi = new ProcessStartInfo
                {
                    FileName = nodeExe,
                    Arguments = $"\"{dashboardScript}\" --mode prod --port 4519 --no-open",
                    WorkingDirectory = appRoot,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                psi.EnvironmentVariables["NODE_ENV"] = "production";
                psi.EnvironmentVariables["EVALUAPRO_FLAVOR"] = "docente-local";
                psi.EnvironmentVariables["DASHBOARD_TRAY_AUTOSTART"] = "0";
                var googleDesktopClientSecret = Environment.GetEnvironmentVariable(
                    "GOOGLE_DESKTOP_CLIENT_SECRET",
                    EnvironmentVariableTarget.User);
                if (!string.IsNullOrWhiteSpace(googleDesktopClientSecret))
                    psi.EnvironmentVariables["GOOGLE_DESKTOP_CLIENT_SECRET"] = googleDesktopClientSecret;
                dashboardProcess = Process.Start(psi);
                googleDesktopClientSecret = null;
                dashboardProcessStartTimeUtc = dashboardProcess?.StartTime.ToUniversalTime();
            }
            else
            {
                WriteStartupDiagnostic($"Launcher dashboard ausente: {dashboardScript}. No se ejecutará un broker alterno.");
            }
        }
        catch (Exception ex)
        {
            WriteStartupDiagnostic($"Error al iniciar dashboard: {ex.Message}");
            Debug.WriteLine($"Error al iniciar backend: {ex.Message}");
        }
    }

    private async Task TryAdoptDashboardAsync(int dashboardPort)
    {
        try
        {
            var lockPath = Path.Combine(appRoot, "logs", "dashboard.lock.json");
            if (!File.Exists(lockPath)) return;

            using var lockDocument = JsonDocument.Parse(File.ReadAllText(lockPath));
            var lockRoot = lockDocument.RootElement;
            if (!lockRoot.TryGetProperty("pid", out var pidElement) ||
                !pidElement.TryGetInt32(out var pid) || pid <= 0 ||
                !lockRoot.TryGetProperty("port", out var portElement) ||
                !portElement.TryGetInt32(out var lockPort) || lockPort != dashboardPort ||
                !lockRoot.TryGetProperty("startedAt", out var lockStartedAtElement) ||
                lockStartedAtElement.ValueKind != JsonValueKind.String ||
                !DateTimeOffset.TryParse(lockStartedAtElement.GetString(), out var lockStartedAt))
            {
                return;
            }

            using var response = await DashboardIdentityHttpClient.GetAsync($"http://127.0.0.1:{dashboardPort}/api/install");
            if (!response.IsSuccessStatusCode) return;

            using var statusDocument = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var status = statusDocument.RootElement;
            if (!TryGetDashboardIdentity(status, out var statusPid, out var statusPort, out var statusRoot, out var statusStartedAt, out var statusInstanceId) ||
                statusPid != pid || statusPort != dashboardPort || !PathsEqual(statusRoot, appRoot) ||
                Math.Abs((statusStartedAt - lockStartedAt).TotalSeconds) > 30)
            {
                return;
            }
            if (statusInstanceId.HasValue &&
                (!lockRoot.TryGetProperty("instanceId", out var lockInstanceElement) ||
                 !Guid.TryParse(lockInstanceElement.GetString(), out var lockInstanceId) || lockInstanceId != statusInstanceId.Value))
            {
                return;
            }

            var process = Process.GetProcessById(pid);
            if (process.HasExited || !IsExpectedDashboardProcess(process) ||
                Math.Abs((process.StartTime.ToUniversalTime() - lockStartedAt.UtcDateTime).TotalSeconds) > 30)
            {
                process.Dispose();
                return;
            }

            dashboardProcess = process;
            dashboardProcessStartTimeUtc = process.StartTime.ToUniversalTime();
            WriteStartupDiagnostic($"Se adoptó el dashboard de esta instalación (PID {pid}) para controlar su ciclo de vida.");
        }
        catch (Exception ex)
        {
            WriteStartupDiagnostic($"No se pudo validar/adoptar el dashboard existente: {ex.Message}");
        }
    }

    private async Task<bool> VerifyDashboardIdentityAsync(Process process, int expectedPort)
    {
        try
        {
            if (process.HasExited || !IsExpectedDashboardProcess(process) || dashboardProcessStartTimeUtc is null ||
                Math.Abs((process.StartTime.ToUniversalTime() - dashboardProcessStartTimeUtc.Value).TotalSeconds) > 1)
            {
                return false;
            }

            var lockPath = Path.Combine(appRoot, "logs", "dashboard.lock.json");
            using var lockDocument = JsonDocument.Parse(await File.ReadAllTextAsync(lockPath));
            var lockRoot = lockDocument.RootElement;
            if (!lockRoot.TryGetProperty("pid", out var lockPidElement) || !lockPidElement.TryGetInt32(out var lockPid) || lockPid != process.Id ||
                !lockRoot.TryGetProperty("port", out var lockPortElement) || !lockPortElement.TryGetInt32(out var lockPort) || lockPort != expectedPort ||
                !lockRoot.TryGetProperty("startedAt", out var lockStartedAtElement) ||
                !DateTimeOffset.TryParse(lockStartedAtElement.GetString(), out var lockStartedAt) ||
                Math.Abs((process.StartTime.ToUniversalTime() - lockStartedAt.UtcDateTime).TotalSeconds) > 30)
            {
                return false;
            }

            using var response = await DashboardIdentityHttpClient.GetAsync($"http://127.0.0.1:{expectedPort}/api/install");
            if (!response.IsSuccessStatusCode) return false;
            using var statusDocument = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return TryGetDashboardIdentity(statusDocument.RootElement, out var statusPid, out var statusPort, out var statusRoot, out var statusStartedAt, out var statusInstanceId) &&
                statusPid == process.Id && statusPort == expectedPort && PathsEqual(statusRoot, appRoot) &&
                (!statusInstanceId.HasValue ||
                 (lockRoot.TryGetProperty("instanceId", out var lockInstanceElement) && Guid.TryParse(lockInstanceElement.GetString(), out var lockInstanceId) && lockInstanceId == statusInstanceId.Value)) &&
                Math.Abs((statusStartedAt - lockStartedAt).TotalSeconds) <= 30;
        }
        catch (Exception ex)
        {
            WriteStartupDiagnostic($"No se pudo confirmar identidad/readiness del dashboard: {ex.GetType().Name}");
            return false;
        }
    }

    private bool IsExpectedDashboardProcess(Process process)
    {
        try
        {
            var expectedNode = Path.GetFullPath(Path.Combine(appRoot, "runtime", "node", "node.exe"));
            var actualImage = Path.GetFullPath(process.MainModule?.FileName ?? string.Empty);
            return PathsEqual(actualImage, expectedNode);
        }
        catch
        {
            return false;
        }
    }

    private static bool TryGetDashboardIdentity(JsonElement status, out int pid, out int port, out string root, out DateTimeOffset startedAt, out Guid? instanceId)
    {
        pid = 0;
        port = 0;
        root = string.Empty;
        startedAt = default;
        instanceId = null;
        if (!status.TryGetProperty("dashboard", out var dashboard) ||
            !dashboard.TryGetProperty("pid", out var pidElement) || !pidElement.TryGetInt32(out pid) || pid <= 0 ||
            !dashboard.TryGetProperty("port", out var portElement) || !portElement.TryGetInt32(out port) || port is <= 0 or > 65535 ||
            !dashboard.TryGetProperty("startedAt", out var startedElement) ||
            !status.TryGetProperty("paths", out var paths) || !paths.TryGetProperty("root", out var rootElement) ||
            rootElement.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        if (dashboard.TryGetProperty("contractVersion", out var contractVersionElement))
        {
            if (!contractVersionElement.TryGetInt32(out var contractVersion) || contractVersion != 1 ||
                !dashboard.TryGetProperty("instanceId", out var instanceIdElement) ||
                !Guid.TryParse(instanceIdElement.GetString(), out var parsedInstanceId) ||
                !dashboard.TryGetProperty("state", out var stateElement) || stateElement.GetString() != "ready")
            {
                return false;
            }
            instanceId = parsedInstanceId;
        }

        if (startedElement.ValueKind == JsonValueKind.Number)
        {
            try { startedAt = DateTimeOffset.FromUnixTimeMilliseconds(startedElement.GetInt64()); }
            catch (ArgumentOutOfRangeException) { return false; }
        }
        else if (startedElement.ValueKind != JsonValueKind.String || !DateTimeOffset.TryParse(startedElement.GetString(), out startedAt))
        {
            return false;
        }

        root = rootElement.GetString() ?? string.Empty;
        return !string.IsNullOrWhiteSpace(root);
    }

    private static async Task<bool> RequestDashboardReconcileAsync(string dashboardUrl)
    {
        try
        {
            using var response = await HttpClient.PostAsync($"{dashboardUrl}/api/lifecycle/reconcile", content: null);
            return response.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    private static async Task<bool> ServicesRespondAsync(string webHealthUrl, string apiHealthUrl)
    {
        var results = await Task.WhenAll(ProbePortAsync(webHealthUrl), ProbePortAsync(apiHealthUrl));
        return results[0] && results[1];
    }

    private static async Task<bool> ProbePortAsync(string url)
    {
        try
        {
            using var response = await HttpClient.GetAsync(url);
            return response.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    private void ShowError(string code, string title, string message)
    {
        SplashOverlay.Visibility = Visibility.Collapsed;
        ErrorTitleTextBlock.Text = title;
        ErrorMessageTextBlock.Text = message;
        ErrorReferenceTextBlock.Text = $"Referencia {code}   ·   Registro local en logs/app-host.log";
        WriteStartupDiagnostic($"{code} {title}");
        ErrorOverlay.Visibility = Visibility.Visible;
        if (IsActive) RetryButton.Focus();
    }

    private async void RetryButton_Click(object sender, RoutedEventArgs e)
    {
        await StartApplicationFlowAsync();
    }

    private void TitleBar_MouseDown(object sender, MouseButtonEventArgs e)
    {
        if (e.ChangedButton == MouseButton.Left)
        {
            DragMove();
        }
    }

    private void MinimizeButton_Click(object sender, RoutedEventArgs e)
    {
        WindowState = WindowState.Minimized;
    }

    private void MaximizeButton_Click(object sender, RoutedEventArgs e)
    {
        WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
        MaximizeBtn.Content = WindowState == WindowState.Maximized ? "🗗" : "🗖";
        MaximizeBtn.ToolTip = WindowState == WindowState.Maximized ? "Restaurar" : "Maximizar";
    }

    private async void AppWebView_WebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!e.Source.StartsWith("http://127.0.0.1:4173/", StringComparison.OrdinalIgnoreCase)) return;

        try
        {
            using var documento = JsonDocument.Parse(e.WebMessageAsJson);
            if (!documento.RootElement.TryGetProperty("type", out var tipo)) return;
            if (tipo.GetString() == "EVALUAPRO_OPEN_EXTERNAL_URL")
            {
                var rawUrl = documento.RootElement.TryGetProperty("url", out var urlElement)
                    ? urlElement.GetString()
                    : null;
                if (!EsAutorizacionGoogleDesktopConfiable(rawUrl))
                {
                    Debug.WriteLine("Se rechazó una solicitud OAuth Desktop externa que no cumple la política local.");
                    return;
                }
                Process.Start(new ProcessStartInfo(rawUrl!) { UseShellExecute = true });
                return;
            }
            if (tipo.GetString() == "EVALUAPRO_UPDATE_HUB")
            {
                var version = documento.RootElement.TryGetProperty("version", out var versionElement)
                    ? versionElement.GetString()
                    : null;
                await DownloadAndOpenLatestInstallerHubAsync(version ?? string.Empty);
                return;
            }
            if (tipo.GetString() != "EVALUAPRO_SELECT_SYNC_FOLDER") return;

            using var dialogo = new Forms.FolderBrowserDialog
            {
                Description = "Selecciona la carpeta local que OneDrive sincroniza entre tus equipos",
                ShowNewFolderButton = true,
                UseDescriptionForTitle = true
            };
            var resultado = dialogo.ShowDialog();
            var respuesta = JsonSerializer.Serialize(new
            {
                type = "EVALUAPRO_SYNC_FOLDER_SELECTED",
                path = resultado == Forms.DialogResult.OK ? dialogo.SelectedPath : null,
                cancelled = resultado != Forms.DialogResult.OK
            });
            AppWebView.CoreWebView2.PostWebMessageAsJson(respuesta);
        }
        catch (Exception ex)
        {
            Debug.WriteLine($"Error al seleccionar la carpeta de sincronización: {ex.Message}");
        }
    }

    private static bool EsAutorizacionGoogleDesktopConfiable(string? rawUrl)
    {
        if (!Uri.TryCreate(rawUrl, UriKind.Absolute, out var uri) ||
            uri.Scheme != Uri.UriSchemeHttps ||
            uri.Port != 443 ||
            !string.Equals(uri.Host, "accounts.google.com", StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(uri.AbsolutePath, "/o/oauth2/v2/auth", StringComparison.Ordinal) ||
            !string.IsNullOrEmpty(uri.UserInfo) ||
            !string.IsNullOrEmpty(uri.Fragment))
        {
            return false;
        }

        var query = System.Web.HttpUtility.ParseQueryString(uri.Query);
        string? Unico(string key)
        {
            var values = query.GetValues(key);
            return values is { Length: 1 } ? values[0] : null;
        }

        var parametrosPermitidos = new HashSet<string>(StringComparer.Ordinal)
        {
            "access_type", "prompt", "scope", "state", "redirect_uri",
            "code_challenge", "code_challenge_method", "response_type", "client_id"
        };
        var claves = query.AllKeys;
        if (claves.Length != parametrosPermitidos.Count) return false;
        foreach (var clave in claves)
        {
            if (clave is null || !parametrosPermitidos.Contains(clave)) return false;
        }

        var clientId = Unico("client_id");
        var redirectUriValue = Unico("redirect_uri");
        var redirectUriValida = Uri.TryCreate(redirectUriValue, UriKind.Absolute, out var redirectUri) &&
            redirectUri.Scheme == Uri.UriSchemeHttp &&
            string.Equals(redirectUri.Host, "127.0.0.1", StringComparison.Ordinal) &&
            redirectUri.Port is > 0 and <= 65535 &&
            string.Equals(redirectUri.AbsolutePath, "/", StringComparison.Ordinal) &&
            string.IsNullOrEmpty(redirectUri.UserInfo) &&
            string.IsNullOrEmpty(redirectUri.Query) &&
            string.IsNullOrEmpty(redirectUri.Fragment);

        var scopes = Unico("scope")?.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var scopesValidos = scopes is { Length: 3 } &&
            new HashSet<string>(scopes, StringComparer.Ordinal).SetEquals(["openid", "email", "profile"]);

        return string.Equals(clientId, GoogleDesktopClientId, StringComparison.Ordinal) &&
            redirectUriValida &&
            string.Equals(Unico("response_type"), "code", StringComparison.Ordinal) &&
            string.Equals(Unico("code_challenge_method"), "S256", StringComparison.Ordinal) &&
            Regex.IsMatch(Unico("code_challenge") ?? string.Empty, "^[A-Za-z0-9_-]{43}$", RegexOptions.CultureInvariant) &&
            Regex.IsMatch(Unico("state") ?? string.Empty, "^[A-Za-z0-9_-]{43}$", RegexOptions.CultureInvariant) &&
            string.Equals(Unico("access_type"), "online", StringComparison.Ordinal) &&
            string.Equals(Unico("prompt"), "select_account", StringComparison.Ordinal) &&
            scopesValidos;
    }

    private async Task<bool> DownloadAndOpenLatestInstallerHubAsync(string requestedVersion)
    {
        if (!Version.TryParse(requestedVersion, out var requested) || requested.Revision >= 0 || requestedVersion.Contains('-'))
        {
            WpfMessageBox.Show("La versión de actualización recibida no es válida.", "EvaluaPro · Actualización", MessageBoxButton.OK, MessageBoxImage.Warning);
            return false;
        }

        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (string.IsNullOrWhiteSpace(localAppData))
            throw new InvalidOperationException("Windows no proporcionó LocalApplicationData para preparar la actualización fuera de la instalación.");
        var updateRoot = Path.Combine(localAppData, "EvaluaProInstaller", "installer-hub", "updates", requestedVersion);
        var targetPath = Path.Combine(updateRoot, $"EvaluaPro-InstallerHub-docente-local-v{requestedVersion}.exe");
        var partialPath = targetPath + "." + Environment.ProcessId + "." + Guid.NewGuid().ToString("N") + ".partial";
        try
        {
            using var client = new HttpClient(new HttpClientHandler { AllowAutoRedirect = true }) { Timeout = TimeSpan.FromMinutes(10) };
            client.DefaultRequestHeaders.UserAgent.ParseAdd("EvaluaPro-AppHost");
            client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
            using var latestResponse = await client.GetAsync(
                "https://api.github.com/repos/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/latest",
                HttpCompletionOption.ResponseHeadersRead);
            latestResponse.EnsureSuccessStatusCode();
            using var releaseJson = await JsonDocument.ParseAsync(await latestResponse.Content.ReadAsStreamAsync());
            var release = releaseJson.RootElement;
            var tag = release.TryGetProperty("tag_name", out var tagElement) ? tagElement.GetString() ?? string.Empty : string.Empty;
            if (!TryParseHubReleaseTag(tag, out var latest) || latest != requested)
                throw new InvalidOperationException("La release cambió desde que se mostró el aviso. Vuelve a buscar actualizaciones.");
            var existingHubPath = TryResolveHubPathForLaunch();
            var knownInstalledHubVersion = existingHubPath is null ? null : ReadTrustedHubVersion(existingHubPath);
            if (knownInstalledHubVersion is not null && latest < knownInstalledHubVersion)
                throw new InvalidOperationException("La release oficial disponible es anterior al Installer Hub ya verificado; se bloqueó la degradación.");
            if (existingHubPath is not null && latest <= ReadInstalledVersion())
            {
                WpfMessageBox.Show("Esta instalación ya está en la versión estable más reciente.", "EvaluaPro · Al día", MessageBoxButton.OK, MessageBoxImage.Information);
                return false;
            }
            if (release.TryGetProperty("draft", out var draft) && draft.GetBoolean())
                throw new InvalidOperationException("La release está en borrador y no se puede instalar.");
            if (release.TryGetProperty("prerelease", out var prerelease) && prerelease.GetBoolean())
                throw new InvalidOperationException("La release es beta y no corresponde al canal estable.");
            var releaseUrl = release.TryGetProperty("html_url", out var htmlElement) ? htmlElement.GetString() ?? string.Empty : string.Empty;
            if (releaseUrl != $"https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/{tag}")
                throw new InvalidOperationException("La release no pertenece al repositorio oficial.");

            var assets = release.GetProperty("assets").EnumerateArray().ToArray();
            var installerName = $"EvaluaPro-InstallerHub-docente-local-v{latest.ToString(3)}.exe";
            var installer = ResolveReleaseAsset(assets, installerName);
            var checksum = ResolveReleaseAsset(assets, $"{installerName}.sha256");
            var manifest = ResolveReleaseAsset(assets, "EvaluaPro-release-manifest.json");
            var prefix = $"https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/download/hub-v{latest.ToString(3)}/";
            if (tag != "hub-v" + latest.ToString(3) || installer.AbsoluteUri != prefix + installerName ||
                checksum.AbsoluteUri != prefix + installerName + ".sha256" ||
                manifest.AbsoluteUri != prefix + "EvaluaPro-release-manifest.json")
                throw new InvalidOperationException("Origen de descarga no autorizado.");
            var answer = WpfMessageBox.Show(
                $"Se encontró Installer Hub v{latest.ToString(3)}. Se descargará el paquete de la release oficial y se comprobará su SHA-256 publicado antes de abrirlo. Después podrás revisar y confirmar cualquier cambio en el propio Hub.\n\n¿Continuar?",
                "EvaluaPro · Actualización disponible",
                MessageBoxButton.YesNo,
                MessageBoxImage.Question);
            if (answer != MessageBoxResult.Yes) return false;

            Directory.CreateDirectory(updateRoot);
            var expectedHash = await ReadExpectedHashAsync(client, checksum);
            await VerifyManifestAsync(client, manifest, latest.ToString(3), expectedHash);
            if (!File.Exists(targetPath) || !HashMatches(targetPath, expectedHash))
            {
                using var response = await client.GetAsync(installer, HttpCompletionOption.ResponseHeadersRead);
                response.EnsureSuccessStatusCode();
                if (response.RequestMessage?.RequestUri is not Uri finalUri || !IsAllowedReleaseHost(finalUri.Host))
                    throw new InvalidOperationException("La descarga salió de los dominios permitidos de GitHub.");
                await using (var target = new FileStream(partialPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1024 * 128, useAsync: true))
                await using (var source = await response.Content.ReadAsStreamAsync())
                    await source.CopyToAsync(target);
                if (!HashMatches(partialPath, expectedHash))
                    throw new InvalidOperationException("La suma SHA-256 del instalador no coincide.");
                File.Move(partialPath, targetPath, overwrite: true);
            }

            if (!VerifyAuthenticode(targetPath) || !HashMatches(targetPath, expectedHash))
                throw new InvalidOperationException("El instalador no tiene firma y hash verificables.");
            using var candidate = new X509Certificate2(X509Certificate.CreateFromSignedFile(targetPath));
            if (!IsApprovedSigner(candidate))
                throw new InvalidOperationException("Certificado no autorizado por Xadiva Pro.");
            if (existingHubPath is not null && VerifyAuthenticode(existingHubPath))
                VerifySameTrustedPublisher(targetPath);
            RegisterTrustedInstallerHub(targetPath, latest, expectedHash);
            var startInfo = new ProcessStartInfo
            {
                FileName = targetPath,
                WorkingDirectory = updateRoot,
                UseShellExecute = true
            };
            if (Process.Start(startInfo) is null)
                throw new InvalidOperationException("Windows no pudo iniciar el Installer Hub descargado.");
            return true;
        }
        catch (Exception ex)
        {
            try { if (File.Exists(partialPath)) File.Delete(partialPath); } catch { }
            WriteStartupDiagnostic($"Falló la actualización segura del Installer Hub: {ex.Message}");
            WpfMessageBox.Show("No se pudo preparar el Installer Hub. La instalación actual no se modificó. Revisa la conexión y el log local de EvaluaPro.", "EvaluaPro · Actualización no disponible", MessageBoxButton.OK, MessageBoxImage.Warning);
            return false;
        }
    }

    private async Task VerifyManifestAsync(HttpClient client, Uri url, string version, string hash)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        using var response = await client.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
        response.EnsureSuccessStatusCode();
        if (response.RequestMessage?.RequestUri is not Uri final || final.Scheme != "https" || !IsAllowedReleaseHost(final.Host))
            throw new InvalidOperationException("Origen de manifiesto no permitido.");
        await response.Content.LoadIntoBufferAsync(1048576).WaitAsync(timeout.Token);
        var data = await response.Content.ReadAsByteArrayAsync(timeout.Token);
        var start = new ProcessStartInfo(Path.Combine(appRoot, "runtime", "node", "node.exe"))
        {
            UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true,
            CreateNoWindow = true, WorkingDirectory = appRoot
        };
        start.Environment.Clear();
        start.Environment["SystemRoot"] = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
        start.ArgumentList.Add(Path.Combine(appRoot, "scripts", "release-integrity.mjs"));
        start.ArgumentList.Add(version);
        start.ArgumentList.Add(hash);
        using var verifier = Process.Start(start) ?? throw new InvalidOperationException("Verificador no disponible.");
        await verifier.StandardInput.BaseStream.WriteAsync(data, timeout.Token);
        verifier.StandardInput.Close();
        await verifier.WaitForExitAsync(timeout.Token);
        if (verifier.ExitCode != 0 || verifier.StandardOutput.ReadToEnd().Trim() != "verified")
            throw new InvalidOperationException("Firma Ed25519 del manifiesto no válida.");
    }

    private static Uri ResolveReleaseAsset(JsonElement[] assets, string expectedName)
    {
        foreach (var asset in assets)
        {
            if (!asset.TryGetProperty("name", out var name) || name.GetString() != expectedName) continue;
            if (!asset.TryGetProperty("browser_download_url", out var urlElement) ||
                !Uri.TryCreate(urlElement.GetString(), UriKind.Absolute, out var url) ||
                url.Scheme != Uri.UriSchemeHttps || !string.Equals(url.Host, "github.com", StringComparison.OrdinalIgnoreCase))
                break;
            return url;
        }
        throw new InvalidOperationException($"La release no incluye el asset oficial requerido: {expectedName}.");
    }

    private static bool TryParseHubReleaseTag(string tag, out Version version)
    {
        version = new Version(0, 0, 0);
        var versionText = tag.StartsWith("hub-v", StringComparison.OrdinalIgnoreCase)
            ? tag[5..]
            : tag.StartsWith("v", StringComparison.OrdinalIgnoreCase) ? tag[1..] : string.Empty;
        if (!Regex.IsMatch(versionText, @"^\d+\.\d+\.\d+$", RegexOptions.CultureInvariant) ||
            !Version.TryParse(versionText, out var parsed) || parsed.Revision >= 0) return false;
        version = parsed;
        return true;
    }

    private static async Task<string> ReadExpectedHashAsync(HttpClient client, Uri checksumUrl)
    {
        using var response = await client.GetAsync(checksumUrl, HttpCompletionOption.ResponseHeadersRead);
        response.EnsureSuccessStatusCode();
        if (response.RequestMessage?.RequestUri is not Uri finalUri || !IsAllowedReleaseHost(finalUri.Host))
            throw new InvalidOperationException("El checksum salió de los dominios permitidos de GitHub.");
        var content = await response.Content.ReadAsStringAsync();
        var match = Regex.Match(content, @"^\s*([a-f0-9]{64})(?:\s+[* ].*)?\s*$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        if (!match.Success) throw new InvalidOperationException("El archivo de suma SHA-256 está mal formado.");
        return match.Groups[1].Value.ToLowerInvariant();
    }

    private static async Task<(string Sha256, bool Signed)> ReadReleaseManifestHashAsync(HttpClient client, Uri manifestUrl, Version expectedVersion, string installerName)
    {
        using var response = await client.GetAsync(manifestUrl, HttpCompletionOption.ResponseHeadersRead);
        response.EnsureSuccessStatusCode();
        if (response.RequestMessage?.RequestUri is not Uri finalUri || !IsAllowedReleaseHost(finalUri.Host))
            throw new InvalidOperationException("El manifiesto salió de los dominios permitidos de GitHub.");
        var manifestText = await response.Content.ReadAsStringAsync();
        if (manifestText.Length > 0 && manifestText[0] == '\uFEFF') manifestText = manifestText[1..];
        using var manifest = JsonDocument.Parse(manifestText);
        var root = manifest.RootElement;
        var versionText = root.TryGetProperty("hubVersion", out var hubVersion)
            ? hubVersion.GetString()
            : root.TryGetProperty("version", out var version) ? version.GetString() : null;
        if (!Version.TryParse(versionText, out var manifestVersion) || manifestVersion != expectedVersion)
            throw new InvalidOperationException("La versión del manifiesto no coincide con la release estable.");
        if (!root.TryGetProperty("artifacts", out var artifacts) || artifacts.ValueKind != JsonValueKind.Array)
            throw new InvalidOperationException("El manifiesto oficial no contiene artefactos verificables.");
        foreach (var artifact in artifacts.EnumerateArray())
        {
            if (!artifact.TryGetProperty("name", out var name) || name.GetString() != installerName) continue;
            if (!artifact.TryGetProperty("sha256", out var hash) || hash.ValueKind != JsonValueKind.String ||
                !Regex.IsMatch(hash.GetString() ?? string.Empty, @"^[a-f0-9]{64}$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
                throw new InvalidOperationException("El manifiesto oficial no contiene un SHA-256 válido para el Hub.");
            if (!artifact.TryGetProperty("signed", out var signedProperty) ||
                signedProperty.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                throw new InvalidOperationException("El manifiesto oficial no declara el estado de firma del Hub.");
            var signed = signedProperty.GetBoolean();
            return (hash.GetString()!.ToLowerInvariant(), signed);
        }
        throw new InvalidOperationException("El manifiesto oficial no registra el instalador Hub esperado.");
    }

    private static bool HashMatches(string path, string expectedHash)
    {
        try
        {
            if (!File.Exists(path)) return false;
            using var stream = File.OpenRead(path);
            return string.Equals(Convert.ToHexString(SHA256.HashData(stream)), expectedHash, StringComparison.OrdinalIgnoreCase);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return false;
        }
    }

    private static string TrustedHubRecordPath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "EvaluaPro", "installer-hub", "trusted-bundle.json");

    private static void RegisterTrustedInstallerHub(string path, string version, string expectedHash)
    {
        if (!HashMatches(path, expectedHash))
            throw new InvalidOperationException("El Hub no coincide con el SHA-256 de la release oficial.");
        var recordPath = TrustedHubRecordPath;
        Directory.CreateDirectory(Path.GetDirectoryName(recordPath)!);
        var temporaryPath = recordPath + ".tmp";
        File.WriteAllText(temporaryPath, JsonSerializer.Serialize(new
        {
            repository = "Dtcsrni/EvaluaPro_Sistema_Universitario",
            version,
            sha256 = expectedHash,
            registeredAtUtc = DateTimeOffset.UtcNow
        }));
        File.Move(temporaryPath, recordPath, overwrite: true);
    }

    private static bool IsTrustedInstallerHub(string path)
    {
        if (VerifyAuthenticode(path)) return true;
        try
        {
            using var record = JsonDocument.Parse(File.ReadAllText(TrustedHubRecordPath));
            var root = record.RootElement;
            return root.TryGetProperty("repository", out var repository) &&
                repository.GetString() == "Dtcsrni/EvaluaPro_Sistema_Universitario" &&
                root.TryGetProperty("sha256", out var sha256) &&
                sha256.ValueKind == JsonValueKind.String && HashMatches(path, sha256.GetString()!);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            return false;
        }
    }

    private static Version? ReadTrustedHubVersion(string path)
    {
        try
        {
            using var record = JsonDocument.Parse(File.ReadAllText(TrustedHubRecordPath));
            var root = record.RootElement;
            if (!root.TryGetProperty("repository", out var repository) ||
                repository.GetString() != "Dtcsrni/EvaluaPro_Sistema_Universitario" ||
                !root.TryGetProperty("sha256", out var sha256) || sha256.ValueKind != JsonValueKind.String ||
                !HashMatches(path, sha256.GetString()!)) return null;
            return root.TryGetProperty("version", out var version) && Version.TryParse(version.GetString(), out var parsed)
                ? parsed
                : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            return null;
        }
    }

    private string? TryResolveHubPathForLaunch()
    {
        try
        {
            var path = ResolveHubPathForLaunch();
            if (IsTrustedInstallerHub(path)) return path;
            WriteStartupDiagnostic("El bundle registrado del Hub no tiene firma válida ni coincide con el hash oficial guardado.");
            return null;
        }
        catch (InvalidOperationException ex)
        {
            WriteStartupDiagnostic($"No hay un Installer Hub registrado disponible: {ex.Message}");
            return null;
        }
    }

    private static bool IsAllowedReleaseHost(string host) =>
        string.Equals(host, "github.com", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(host, "release-assets.githubusercontent.com", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(host, "objects.githubusercontent.com", StringComparison.OrdinalIgnoreCase);

    private bool IsApprovedSigner(X509Certificate2 signer)
    {
        using var policy = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(appRoot, "scripts", "release-trust.json")));
        var id = signer.GetCertHashString(HashAlgorithmName.SHA256);
        foreach (var denied in policy.RootElement.GetProperty("revoked").EnumerateArray())
            if (denied.GetString() == id) return false;
        foreach (var allowed in policy.RootElement.GetProperty("signers").EnumerateArray())
            if (allowed.GetString() == id) return true;
        return false;
    }

    private void VerifySameTrustedPublisher(string installerPath)
    {
        var installedHubPath = ResolveInstalledHubPath();
        if (!VerifyAuthenticode(installedHubPath) || !VerifyAuthenticode(installerPath))
            throw new InvalidOperationException("Windows no validó la firma Authenticode del Hub instalado o del instalador descargado.");
        using var installedCert = new X509Certificate2(X509Certificate.CreateFromSignedFile(installedHubPath));
        using var updateCert = new X509Certificate2(X509Certificate.CreateFromSignedFile(installerPath));
        if (!string.Equals(installedCert.Thumbprint, updateCert.Thumbprint, StringComparison.OrdinalIgnoreCase)
            && !(IsApprovedSigner(installedCert) && IsApprovedSigner(updateCert)))
            throw new InvalidOperationException("El instalador está firmado por un editor distinto al del Hub instalado.");
    }

    private static string ResolveInstalledHubPath()
    {
        var candidate = EnumerateInstalledHubPaths().FirstOrDefault();
        return candidate ?? throw new InvalidOperationException("No se encontró en el registro el Installer Hub instalado para fijar la identidad del editor.");
    }

    private static IReadOnlyList<string> EnumerateInstalledHubPaths()
    {
        var candidates = new List<string>();
        foreach (var registryRoot in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            try
            {
                using var uninstallKey = registryRoot.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall");
                if (uninstallKey is null) continue;
                foreach (var subKeyName in uninstallKey.GetSubKeyNames())
                {
                    try
                    {
                        using var bundleKey = uninstallKey.OpenSubKey(subKeyName);
                        var displayName = Convert.ToString(bundleKey?.GetValue("DisplayName")) ?? string.Empty;
                        var cachedBundle = Convert.ToString(bundleKey?.GetValue("BundleCachePath")) ?? string.Empty;
                        if (!displayName.Contains("EvaluaPro", StringComparison.OrdinalIgnoreCase) ||
                            !Path.IsPathFullyQualified(cachedBundle) || !File.Exists(cachedBundle)) continue;

                        var fileName = Path.GetFileName(cachedBundle);
                        if (!fileName.StartsWith("EvaluaPro-InstallerHub-docente-local", StringComparison.OrdinalIgnoreCase) ||
                            !fileName.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) continue;
                        candidates.Add(cachedBundle);
                    }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                }
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        return candidates.Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    }

    private static bool VerifyAuthenticode(string path)
    {
        var fileInfo = new WinTrustFileInfo(path);
        var fileInfoPointer = Marshal.AllocHGlobal(Marshal.SizeOf<WinTrustFileInfo>());
        try
        {
            Marshal.StructureToPtr(fileInfo, fileInfoPointer, false);
            var trustData = new WinTrustData(fileInfoPointer);
            return WinVerifyTrust(IntPtr.Zero, new Guid("00AAC56B-CD44-11D0-8CC2-00C04FC295EE"), ref trustData) == 0;
        }
        finally
        {
            Marshal.DestroyStructure<WinTrustFileInfo>(fileInfoPointer);
            Marshal.FreeHGlobal(fileInfoPointer);
        }
    }

    [DllImport("wintrust.dll", ExactSpelling = true, PreserveSig = true)]
    private static extern uint WinVerifyTrust(IntPtr hwnd, [MarshalAs(UnmanagedType.LPStruct)] Guid actionId, ref WinTrustData trustData);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private sealed class WinTrustFileInfo
    {
        public uint StructSize = (uint)Marshal.SizeOf<WinTrustFileInfo>();
        [MarshalAs(UnmanagedType.LPWStr)] public string FilePath;
        public IntPtr FileHandle;
        public IntPtr KnownSubject;
        public WinTrustFileInfo(string filePath) => FilePath = filePath;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WinTrustData
    {
        public uint StructSize;
        public IntPtr PolicyCallbackData;
        public IntPtr SipClientData;
        public uint UiChoice;
        public uint RevocationChecks;
        public uint UnionChoice;
        public IntPtr FileInfo;
        public uint StateAction;
        public IntPtr StateData;
        public IntPtr UrlReference;
        public uint ProviderFlags;
        public uint UiContext;
        public IntPtr SignatureSettings;

        public WinTrustData(IntPtr fileInfo)
        {
            StructSize = (uint)Marshal.SizeOf<WinTrustData>();
            PolicyCallbackData = IntPtr.Zero;
            SipClientData = IntPtr.Zero;
            UiChoice = 2;
            RevocationChecks = 1;
            UnionChoice = 1;
            FileInfo = fileInfo;
            StateAction = 0;
            StateData = IntPtr.Zero;
            UrlReference = IntPtr.Zero;
            ProviderFlags = 0x00000080;
            UiContext = 0;
            SignatureSettings = IntPtr.Zero;
        }
    }

    private void CloseButton_Click(object sender, RoutedEventArgs e)
    {
        Close();
    }

    private int ReadDashboardPort()
    {
        try
        {
            var lockPath = Path.Combine(appRoot, "logs", "dashboard.lock.json");
            if (!File.Exists(lockPath)) return DashboardPortFallback;

            using var document = JsonDocument.Parse(File.ReadAllText(lockPath));
            if (document.RootElement.TryGetProperty("port", out var portElement) &&
                portElement.TryGetInt32(out var port) &&
                port > 0 && port <= 65535)
            {
                return port;
            }
        }
        catch
        {
            // Use the production default when the lock is absent or invalid.
        }

        return DashboardPortFallback;
    }

    private async Task<bool> ShutdownServicesAsync()
    {
        if (!await EnsureDashboardProcessForShutdownAsync()) return false;
        if (dashboardProcess == null) return true;

        var process = dashboardProcess;
        var dashboardPort = ReadDashboardPort();
        if (!await VerifyDashboardIdentityAsync(process, dashboardPort))
        {
            WriteStartupDiagnostic("Se cancela el cierre: no se pudo volver a verificar la identidad del dashboard.");
            return false;
        }

        try
        {
            using var response = await HttpClient.PostAsync(
                $"http://127.0.0.1:{dashboardPort}/api/shutdown",
                content: null);
            if (response.IsSuccessStatusCode) await Task.Delay(500);
        }
        catch (Exception ex)
        {
            // El cierre del árbol verificado sigue siendo el respaldo determinista.
            WriteStartupDiagnostic($"Falló la solicitud ordenada de cierre del dashboard: {ex.GetType().Name}.");
        }

        try
        {
            if (!process.HasExited && IsExpectedDashboardProcess(process) && dashboardProcessStartTimeUtc is not null &&
                Math.Abs((process.StartTime.ToUniversalTime() - dashboardProcessStartTimeUtc.Value).TotalSeconds) <= 1)
            {
                process.Kill(entireProcessTree: true);
                if (!await Task.Run(() => process.WaitForExit(8_000)))
                {
                    WriteStartupDiagnostic($"El dashboard verificado PID {process.Id} no terminó después de detener su árbol.");
                    return false;
                }
            }
        }
        catch (Exception ex)
        {
            WriteStartupDiagnostic($"No se pudo detener el árbol verificado del dashboard: {ex.GetType().Name}.");
            return false;
        }

        return process.HasExited;
    }

    private async Task<bool> EnsureDashboardProcessForShutdownAsync()
    {
        var dashboardPort = ReadDashboardPort();
        if (dashboardProcess != null)
        {
            try
            {
                if (!dashboardProcess.HasExited && await VerifyDashboardIdentityAsync(dashboardProcess, dashboardPort))
                    return true;
            }
            catch (Exception ex)
            {
                WriteStartupDiagnostic($"No se pudo revalidar el dashboard antes del cierre: {ex.GetType().Name}.");
            }

            dashboardProcess.Dispose();
            dashboardProcess = null;
            dashboardProcessStartTimeUtc = null;
        }

        await TryAdoptDashboardAsync(dashboardPort);
        if (dashboardProcess != null && !dashboardProcess.HasExited &&
            await VerifyDashboardIdentityAsync(dashboardProcess, dashboardPort))
        {
            return true;
        }

        var webResponds = await ProbePortAsync("http://127.0.0.1:4173/");
        var apiResponds = await ProbePortAsync("http://127.0.0.1:4000/api/salud");
        if (webResponds || apiResponds)
        {
            WriteStartupDiagnostic("No se cerrará la ventana: hay servicios locales respondiendo, pero su identidad no se pudo verificar para detenerlos.");
            return false;
        }

        return true;
    }

    private void MainWindow_Closing(object? sender, System.ComponentModel.CancelEventArgs e)
    {
        WriteStartupDiagnostic($"Solicitud Closing: closeAuthorized={closeAuthorized}, isStopping={isStopping}, isVisible={IsVisible}, installerHub={App.IsInstallerHubInvocation}.");
        if (shutdownCompleted) return;
        if (App.IsInstallerHubInvocation) return;
        if (closeAuthorized) return;

        // Cancel every close request until the user chooses what to do with services.
        e.Cancel = true;
        if (isStopping || closePromptPending) return;
        closePromptPending = true;
        WriteStartupDiagnostic("Se va a mostrar la confirmación de cierre.");
        // WPF no permite abrir otro Window/MessageBox mientras el Window que
        // recibió Closing aún está marcado como cerrándose. Cancelar aquí y
        // mostrar el prompt después del evento evita EnsureHandle/Visibility
        // sobre una ventana en transición.
        _ = Dispatcher.BeginInvoke(new Action(() => _ = ShowCloseConfirmationAsync()));
    }

    private async Task ShowCloseConfirmationAsync()
    {
        try
        {
            // The close event may already be unwinding when this deferred
            // confirmation runs. An owner would make WPF query this Window's
            // native handle/visibility during that transition.
            var choice = WpfMessageBox.Show(
                "¿Cerrar EvaluaPro?\n\nSí: detener API e interfaz y cerrar.\nNo: dejar los servicios activos en segundo plano y cerrar solo la ventana.\nCancelar: volver a EvaluaPro.",
                "EvaluaPro · Cerrar",
                MessageBoxButton.YesNoCancel,
                MessageBoxImage.Question,
                MessageBoxResult.No);
            WriteStartupDiagnostic($"Respuesta de confirmación de cierre: {choice}.");

            if (choice == MessageBoxResult.Cancel) return;
            if (choice == MessageBoxResult.No)
            {
                if (System.Windows.Application.Current is App app) app.EnterTrayMode(this);
                return;
            }

            isStopping = true;
            var stopped = await ShutdownServicesAsync();
            if (!stopped)
            {
                isStopping = false;
                WpfMessageBox.Show(
                    this,
                    "No pude verificar que los servicios de EvaluaPro se detuvieran. La ventana permanece abierta para evitar dejar servicios activos sin control.",
                    "EvaluaPro · No se pudo detener",
                    MessageBoxButton.OK,
                    MessageBoxImage.Warning);
                return;
            }

            shutdownCompleted = true;
            closeAuthorized = true;
            // El usuario pudo haber elegido antes "No" y dejado WPF en
            // OnExplicitShutdown. Cerrar solo la ventana no termina entonces
            // el host aunque los servicios ya se hayan detenido.
            _ = Dispatcher.BeginInvoke(new Action(() => System.Windows.Application.Current.Shutdown()));
        }
        catch (Exception ex)
        {
            isStopping = false;
            WriteStartupDiagnostic($"Falló el flujo de confirmación/cierre: {ex.GetType().Name}: {ex.Message}");
        }
        finally
        {
            closePromptPending = false;
        }
    }

    internal async Task ShutdownFromTrayAsync()
    {
        if (isStopping || shutdownCompleted) return;
        isStopping = true;
        var stopped = await ShutdownServicesAsync();
        if (!stopped)
        {
            isStopping = false;
            ShowInTaskbar = true;
            if (!IsVisible) Show();
            Activate();
            WpfMessageBox.Show(
                this,
                "No pude verificar que los servicios de EvaluaPro se detuvieran. La aplicación sigue activa; revisa el log de diagnóstico.",
                "EvaluaPro · No se pudo detener",
                MessageBoxButton.OK,
                MessageBoxImage.Warning);
            return;
        }

        shutdownCompleted = true;
        closeAuthorized = true;
        System.Windows.Application.Current.Shutdown();
    }
}
