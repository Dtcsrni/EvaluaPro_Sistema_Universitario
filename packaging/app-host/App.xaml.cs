using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Windows;
using System.Windows.Threading;

namespace EvaluaPro.AppHost;

public partial class App : System.Windows.Application
{
    private const string DesktopSingletonMutexName = @"Local\EvaluaProDesktopSingleton";
    private const string HubBootstrapSingletonMutexName = @"Local\EvaluaProHubBootstrapSingleton";
    private const int SwRestore = 9;
    private static readonly TimeSpan OrphanedInstanceMinimumAge = TimeSpan.FromSeconds(30);
    private static Mutex? desktopSingletonMutex;
    private static Mutex? hubBootstrapSingletonMutex;
    private NativeTrayIcon? trayIcon;
    private CancellationTokenSource? desktopControlPipeCancellation;
    private static bool ownsDesktopSingleton;
    private delegate bool EnumWindowsCallback(IntPtr hWnd, IntPtr lParam);
    internal static bool IsInstallerHubInvocation { get; private set; }
    internal static bool IsTrayStartupInvocation { get; private set; }

    protected override async void OnStartup(StartupEventArgs e)
    {
        if (e.Args.Any(argument =>
            string.Equals(argument, "--shutdown", StringComparison.OrdinalIgnoreCase)))
        {
            var exitCode = await RequestHeadlessShutdownAsync();
            // This invocation intentionally never creates a WPF window. Exit
            // directly after the bounded IPC request so the caller cannot wait
            // forever on a dispatcher that has not entered the normal UI loop.
            Environment.Exit(exitCode);
            return;
        }

        if (e.Args.Any(argument =>
            string.Equals(argument, "--regenerate-shortcuts", StringComparison.OrdinalIgnoreCase)))
        {
            Shutdown(ShortcutReconciler.Regenerate());
            return;
        }

        IsInstallerHubInvocation = e.Args.Any(argument =>
            string.Equals(argument, "--installer-hub", StringComparison.OrdinalIgnoreCase));
        IsTrayStartupInvocation = e.Args.Any(argument =>
            string.Equals(argument, "--tray-start", StringComparison.OrdinalIgnoreCase));

        if (IsInstallerHubInvocation && !TryAcquireHubBootstrapSingleton())
        {
            Shutdown();
            return;
        }

        IsTrayStartupInvocation = !IsInstallerHubInvocation && e.Args.Any(argument =>
            string.Equals(argument, "--tray-start", StringComparison.OrdinalIgnoreCase));

        if (!IsInstallerHubInvocation && !TryAcquireDesktopSingleton())
        {
            var command = IsTrayStartupInvocation ? "ensure-running-background" : "ensure-running";
            var requested = await RequestExistingInstanceCommandAsync(command);
            if (!requested)
            {
                // If the host is still starting or its pipe is unavailable, keep
                // the previous safe behavior: focus it when possible, never kill it.
                FocusExistingWindow();
            }
            LogLifecycleDiagnostic("DesktopSingleton", requested
                ? $"Instancia duplicada solicitó recuperación del host ({command})."
                : "Instancia duplicada no pudo solicitar recuperación; se intentó enfocar el host activo.");
            Shutdown();
            return;
        }

        if (!IsInstallerHubInvocation)
            ShortcutReconciler.EnsureCurrent();

        base.OnStartup(e);
        Exit += App_Exit;

        AppDomain.CurrentDomain.UnhandledException += (s, args) =>
        {
            LogException("AppDomain", args.ExceptionObject as Exception);
        };

        DispatcherUnhandledException += (s, args) =>
        {
            LogException("Dispatcher", args.Exception);
            args.Handled = true;
            System.Windows.MessageBox.Show($"Error en EvaluaPro: {args.Exception.Message}\n\nRevisa logs/app-host-error.log", "EvaluaPro", MessageBoxButton.OK, MessageBoxImage.Error);
        };

        MainWindow = new MainWindow();
        if (!IsInstallerHubInvocation) StartDesktopControlPipe();
        MainWindow.Show();
    }

    private static string GetDesktopControlPipeName()
    {
        var identity = WindowsIdentity.GetCurrent().User?.Value ?? Environment.UserName;
        var session = Process.GetCurrentProcess().SessionId;
        var digest = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{identity}|{session}")))[..24];
        return $"EvaluaPro-Desktop-{digest}";
    }

    private void StartDesktopControlPipe()
    {
        desktopControlPipeCancellation = new CancellationTokenSource();
        var cancellationToken = desktopControlPipeCancellation.Token;
        _ = Task.Run(async () =>
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                try
                {
                    await using var pipe = new NamedPipeServerStream(
                        GetDesktopControlPipeName(),
                        PipeDirection.InOut,
                        maxNumberOfServerInstances: 1,
                        PipeTransmissionMode.Byte,
                        PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
                    LogLifecycleDiagnostic("DesktopControl.Pipe", "Canal local listo para órdenes del mismo usuario y sesión.");
                    await pipe.WaitForConnectionAsync(cancellationToken);
                    using var reader = new StreamReader(pipe, Encoding.UTF8, detectEncodingFromByteOrderMarks: false, bufferSize: 1024, leaveOpen: true);
                    var command = await reader.ReadLineAsync(cancellationToken);
                    if (command is "ensure-running" or "ensure-running-background")
                    {
                        var startInBackground = command == "ensure-running-background";
                        LogLifecycleDiagnostic("DesktopControl.EnsureRunning", $"Solicitud de recuperación recibida (bandeja={startInBackground}).");
                        _ = Dispatcher.BeginInvoke(new Action(async () =>
                        {
                            try
                            {
                                if (this.MainWindow is not EvaluaPro.AppHost.MainWindow window) return;
                                SetTrayStartupInvocation(startInBackground);
                                if (!startInBackground) RestoreWindow(window);
                                await window.StartApplicationFlowAsync();
                            }
                            catch (Exception ex)
                            {
                                LogException("DesktopControl.EnsureRunning", ex);
                            }
                        }));
                        using (var writer = new StreamWriter(pipe, Encoding.UTF8, bufferSize: 1024, leaveOpen: true) { AutoFlush = true })
                        {
                            await writer.WriteLineAsync("accepted");
                            await writer.FlushAsync(cancellationToken);
                        }
                        continue;
                    }

                    if (!string.Equals(command, "shutdown", StringComparison.Ordinal))
                    {
                        continue;
                    }

                    LogLifecycleDiagnostic("DesktopControl.Shutdown", "Orden unidireccional recibida por el host; cierre ordenado programado.");
                    _ = Dispatcher.BeginInvoke(new Action(async () =>
                    {
                        try
                        {
                            if (this.MainWindow is EvaluaPro.AppHost.MainWindow window) await window.ShutdownFromTrayAsync();
                        }
                        catch (Exception ex)
                        {
                            LogException("DesktopControl.Shutdown", ex);
                        }
                    }));
                }
                catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    LogException("DesktopControl.Pipe", ex);
                    if (!cancellationToken.IsCancellationRequested) await Task.Delay(500, cancellationToken);
                }
            }
        }, cancellationToken);
    }

    private static async Task<bool> RequestExistingInstanceCommandAsync(string command)
    {
        using var self = Process.GetCurrentProcess();
        Process? target = null;
        try
        {
            var currentPath = TryGetExecutablePath(self);
            foreach (var candidate in Process.GetProcessesByName("EvaluaPro"))
            {
                if (candidate.Id == self.Id)
                {
                    candidate.Dispose();
                    continue;
                }

                try
                {
                    if (candidate.SessionId == self.SessionId &&
                        PathsEqual(TryGetExecutablePath(candidate), currentPath))
                    {
                        target = candidate;
                        break;
                    }
                }
                catch
                {
                    // An inaccessible or exiting process is never a valid target.
                }

                candidate.Dispose();
            }

            if (target is null)
            {
                LogLifecycleDiagnostic("DesktopControl.EnsureRunning", "No se encontró un App Host de la misma instalación y sesión.");
                return false;
            }

            using var client = new NamedPipeClientStream(
                ".", GetDesktopControlPipeName(), PipeDirection.InOut, PipeOptions.Asynchronous);
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(8));
            await client.ConnectAsync(timeout.Token);
            using var writer = new StreamWriter(client, Encoding.UTF8, bufferSize: 1024, leaveOpen: true) { AutoFlush = true };
            await writer.WriteLineAsync(command);
            await writer.FlushAsync(timeout.Token);
            using var reader = new StreamReader(client, Encoding.UTF8, detectEncodingFromByteOrderMarks: false, bufferSize: 1024, leaveOpen: true);
            return string.Equals(await reader.ReadLineAsync(timeout.Token), "accepted", StringComparison.Ordinal);
        }
        catch (Exception ex)
        {
            LogLifecycleDiagnostic("DesktopControl.EnsureRunning", $"No se pudo entregar la solicitud acotada al host identificado: {ex.GetType().Name}: {ex.Message}");
            return false;
        }
        finally
        {
            target?.Dispose();
        }
    }

    internal static void SetTrayStartupInvocation(bool isTrayStartup) => IsTrayStartupInvocation = isTrayStartup;

    private static async Task<int> RequestHeadlessShutdownAsync()
    {
        var self = Process.GetCurrentProcess();
        Process? target = null;
        try
        {
            foreach (var candidate in Process.GetProcessesByName("EvaluaPro"))
            {
                if (candidate.Id == self.Id) { candidate.Dispose(); continue; }
                try
                {
                    if (candidate.SessionId == self.SessionId &&
                        PathsEqual(TryGetExecutablePath(candidate), TryGetExecutablePath(self)))
                    {
                        target = candidate;
                        break;
                    }
                }
                catch { candidate.Dispose(); }
                if (!ReferenceEquals(candidate, target)) candidate.Dispose();
            }

            if (target is null)
            {
                LogLifecycleDiagnostic("DesktopControl.Shutdown", "No hay un App Host instalado de esta sesión para cerrar.");
                return 2;
            }

            using var client = new NamedPipeClientStream(
                ".", GetDesktopControlPipeName(), PipeDirection.Out, PipeOptions.Asynchronous);
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(8));
            try
            {
                await client.ConnectAsync(timeout.Token);
                using var writer = new StreamWriter(client, Encoding.UTF8, bufferSize: 1024, leaveOpen: true) { AutoFlush = true };
                await writer.WriteLineAsync("shutdown");
                await writer.FlushAsync(timeout.Token);
                LogLifecycleDiagnostic("DesktopControl.Shutdown", "Orden de cierre enviada al host verificado.");
                return 0;
            }
            catch (Exception ex)
            {
                LogLifecycleDiagnostic("DesktopControl.Shutdown", $"No se pudo entregar la orden de cierre al host identificado: {ex.GetType().Name}: {ex.Message}");
                return 3;
            }

        }
        finally
        {
            target?.Dispose();
            self.Dispose();
        }
    }

    private static bool TryAcquireDesktopSingleton()
    {
        for (var attempt = 0; attempt < 2; attempt++)
        {
            try
            {
                desktopSingletonMutex = new Mutex(
                    initiallyOwned: false,
                    name: DesktopSingletonMutexName,
                    createdNew: out _);
                try
                {
                    ownsDesktopSingleton = desktopSingletonMutex.WaitOne(0);
                    if (ownsDesktopSingleton) return true;
                }
                catch (AbandonedMutexException)
                {
                    ownsDesktopSingleton = true;
                    return true;
                }

                // A crashed or hung App Host can retain the singleton while
                // exposing no window. Recover only the exact executable and
                // session after a startup grace period, then retry ownership.
                if (attempt == 0 && TryRecoverOrphanedInstance())
                {
                    DisposeUnownedSingleton();
                    Thread.Sleep(250);
                    continue;
                }

                return false;
            }
            catch (Exception ex)
            {
                LogException("DesktopSingleton.Acquire", ex);
                DisposeUnownedSingleton();
                return false;
            }
        }

        return false;
    }

    private static bool TryAcquireHubBootstrapSingleton()
    {
        try
        {
            hubBootstrapSingletonMutex = new Mutex(initiallyOwned: true, HubBootstrapSingletonMutexName, out var createdNew);
            if (createdNew) return true;
            hubBootstrapSingletonMutex.Dispose();
            hubBootstrapSingletonMutex = null;
            return false;
        }
        catch (Exception ex)
        {
            LogException("HubBootstrapSingleton.Acquire", ex);
            return false;
        }
    }

    private static bool TryRecoverOrphanedInstance()
    {
        var currentProcess = Process.GetCurrentProcess();
        var currentPath = TryGetExecutablePath(currentProcess);

        try
        {
            foreach (var existingProcess in Process.GetProcessesByName("EvaluaPro"))
            {
                using (existingProcess)
                {
                    if (existingProcess.Id == currentProcess.Id ||
                        existingProcess.SessionId != currentProcess.SessionId ||
                        !PathsEqual(TryGetExecutablePath(existingProcess), currentPath))
                    {
                        continue;
                    }

                    existingProcess.Refresh();
                    // MainWindowHandle is zero for a hidden tray window. Enumerate
                    // all top-level windows before treating a process as orphaned;
                    // otherwise a second launch can kill the healthy tray host and
                    // become a duplicate owner of the singleton mutex.
                    if (existingProcess.MainWindowHandle != IntPtr.Zero ||
                        FindTopLevelWindow(existingProcess.Id) != IntPtr.Zero)
                    {
                        LogLifecycleDiagnostic("DesktopSingleton.OrphanGuard", $"La instancia PID {existingProcess.Id} conserva una ventana superior, incluso si está oculta; no se recupera como huérfana.");
                        return false;
                    }

                    var age = DateTime.UtcNow - existingProcess.StartTime.ToUniversalTime();
                    if (age < OrphanedInstanceMinimumAge)
                    {
                        LogDiagnostic("DesktopSingleton", $"Instancia sin ventana aún está dentro de la gracia de arranque ({age.TotalSeconds:F0}s).");
                        return false;
                    }

                    LogDiagnostic("DesktopSingleton", $"Recuperando instancia huérfana PID {existingProcess.Id} sin ventana tras {age.TotalSeconds:F0}s.");
                    existingProcess.Kill(entireProcessTree: true);
                    if (!existingProcess.WaitForExit(3_000))
                    {
                        LogDiagnostic("DesktopSingleton", $"No terminó la instancia huérfana PID {existingProcess.Id} dentro del límite.");
                        return false;
                    }

                    return true;
                }
            }
        }
        catch (Exception ex)
        {
            LogException("DesktopSingleton.Recover", ex);
        }

        return false;
    }

    private static string? TryGetExecutablePath(Process process)
    {
        try
        {
            return process.MainModule?.FileName;
        }
        catch
        {
            return null;
        }
    }

    private static bool PathsEqual(string? left, string? right)
    {
        if (string.IsNullOrWhiteSpace(left) || string.IsNullOrWhiteSpace(right)) return false;

        try
        {
            return string.Equals(
                Path.GetFullPath(left).TrimEnd(Path.DirectorySeparatorChar),
                Path.GetFullPath(right).TrimEnd(Path.DirectorySeparatorChar),
                StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    private static void DisposeUnownedSingleton()
    {
        try
        {
            if (desktopSingletonMutex is not null && !ownsDesktopSingleton)
            {
                desktopSingletonMutex.Dispose();
            }
        }
        catch (Exception ex)
        {
            LogException("DesktopSingleton.Dispose", ex);
        }
        finally
        {
            if (!ownsDesktopSingleton) desktopSingletonMutex = null;
        }
    }

    private static void FocusExistingWindow()
    {
        try
        {
            var currentProcessId = Environment.ProcessId;
            var currentProcess = Process.GetCurrentProcess();
            var currentPath = TryGetExecutablePath(currentProcess);
            var currentSessionId = currentProcess.SessionId;
            for (var attempt = 0; attempt < 12; attempt++)
            {
                foreach (var existingProcess in Process.GetProcessesByName("EvaluaPro"))
                {
                    using (existingProcess)
                    {
                        if (existingProcess.Id == currentProcessId ||
                            existingProcess.SessionId != currentSessionId ||
                            !PathsEqual(TryGetExecutablePath(existingProcess), currentPath))
                        {
                            continue;
                        }

                        existingProcess.Refresh();
                        var handle = existingProcess.MainWindowHandle;
                        if (handle == IntPtr.Zero)
                            handle = FindTopLevelWindow(existingProcess.Id);
                        if (handle != IntPtr.Zero)
                        {
                            ShowWindow(handle, SwRestore);
                            SetForegroundWindow(handle);
                            return;
                        }
                    }
                }

                Thread.Sleep(50);
            }
        }
        catch (Exception ex)
        {
            LogException("DesktopSingleton.Focus", ex);
        }
    }

    private static IntPtr FindTopLevelWindow(int processId)
    {
        var result = IntPtr.Zero;
        EnumWindows((handle, lParam) =>
        {
            GetWindowThreadProcessId(handle, out var ownerProcessId);
            if (ownerProcessId != (uint)processId) return true;
            result = handle;
            return false;
        }, IntPtr.Zero);
        return result;
    }

    private void App_Exit(object? sender, ExitEventArgs e)
    {
        desktopControlPipeCancellation?.Cancel();
        desktopControlPipeCancellation?.Dispose();
        desktopControlPipeCancellation = null;
        trayIcon?.Dispose();
        trayIcon = null;
        ReleaseDesktopSingleton();
        ReleaseHubBootstrapSingleton();
    }

    internal void EnterTrayMode(MainWindow window)
    {
        ShutdownMode = ShutdownMode.OnExplicitShutdown;
        trayIcon ??= new NativeTrayIcon(
            () => Dispatcher.BeginInvoke(new Action(() => RestoreWindow(window))),
            () => Dispatcher.BeginInvoke(new Action(() => _ = window.ShutdownFromTrayAsync())));
        void ScheduleHide(int retriesRemaining)
        {
            var timer = new DispatcherTimer(DispatcherPriority.Background, window.Dispatcher)
            {
                Interval = TimeSpan.FromMilliseconds(200)
            };
            EventHandler? tick = null;
            tick = (_, _) =>
            {
                timer.Stop();
                if (tick is not null) timer.Tick -= tick;
                if (window.Dispatcher.HasShutdownStarted || window.Dispatcher.HasShutdownFinished) return;
                if (!window.IsLoaded) return;
                try
                {
                    window.ShowInTaskbar = false;
                    if (window.IsVisible) window.Hide();
                    LogLifecycleDiagnostic("Tray", "Ventana oculta; API y dashboard continúan en el host local.");
                }
                catch (InvalidOperationException ex) when (retriesRemaining > 0)
                {
                    // WPF can keep the native Window in its Closing transition
                    // briefly after a modal confirmation returns. Retry outside
                    // that transition instead of logging a false app-host error.
                    LogLifecycleDiagnostic("Tray.HideWindow.Deferred", $"La ventana sigue en transición de cierre; reintento restante={retriesRemaining}. {ex.Message}");
                    ScheduleHide(retriesRemaining - 1);
                }
                catch (Exception ex)
                {
                    LogException("Tray.HideWindow", ex);
                }
            };
            timer.Tick += tick;
            timer.Start();
        }

        // The timer runs after the modal confirmation returns; bounded retries
        // cover WPF versions that finish the cancelled Closing transition later.
        ScheduleHide(retriesRemaining: 5);
    }

    private static void RestoreWindow(MainWindow window)
    {
        window.ShowInTaskbar = true;
        if (!window.IsVisible) window.Show();
        if (window.WindowState == WindowState.Minimized) window.WindowState = WindowState.Normal;
        window.Activate();
    }

    private static void ReleaseHubBootstrapSingleton()
    {
        try
        {
            hubBootstrapSingletonMutex?.ReleaseMutex();
            hubBootstrapSingletonMutex?.Dispose();
        }
        catch (Exception ex) { LogException("HubBootstrapSingleton.Release", ex); }
        finally { hubBootstrapSingletonMutex = null; }
    }

    private static void ReleaseDesktopSingleton()
    {
        try
        {
            if (desktopSingletonMutex is not null)
            {
                if (ownsDesktopSingleton)
                {
                    desktopSingletonMutex.ReleaseMutex();
                }

                desktopSingletonMutex.Dispose();
            }
        }
        catch (Exception ex)
        {
            LogException("DesktopSingleton.Release", ex);
        }
        finally
        {
            desktopSingletonMutex = null;
            ownsDesktopSingleton = false;
        }
    }

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsCallback callback, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    private static void LogException(string source, Exception? ex)
    {
        LogDiagnostic(source, ex?.ToString() ?? "Unknown error");
    }

    private static void LogLifecycleDiagnostic(string source, string message)
    {
        try
        {
            var logPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EvaluaPro", "logs", "app-host.log");
            Directory.CreateDirectory(Path.GetDirectoryName(logPath)!);
            File.AppendAllText(logPath, $"[{DateTime.UtcNow:u}] [{source}] {message}{Environment.NewLine}");
        }
        catch { }
    }

    private static void LogDiagnostic(string source, string message)
    {
        try
        {
            var logPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EvaluaPro", "logs", "app-host-error.log");
            Directory.CreateDirectory(Path.GetDirectoryName(logPath)!);
            File.AppendAllText(logPath, $"[{DateTime.UtcNow:u}] [{source}] {message}{Environment.NewLine}");
        }
        catch { }
    }
}
