using System;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using MacUI.Desktop.Native;

internal static class MenuUiTests
{
    internal static int Run(string locales)
    {
        string directory = Path.Combine(Path.GetTempPath(), "macui-menu-ui-" + Guid.NewGuid().ToString("N"));
        string files = Path.Combine(directory, "files"); Directory.CreateDirectory(files);
        var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        int exitCode = 0;
        app.DispatcherUnhandledException += delegate(object sender, System.Windows.Threading.DispatcherUnhandledExceptionEventArgs e) {
            Console.Error.WriteLine(e.Exception); e.Handled = true; exitCode = 1; app.Shutdown();
        };
        app.Dispatcher.BeginInvoke(new Action(async delegate {
            try
            {
                var model = new DesktopModel(new LayoutStore(Path.Combine(directory, "config")), new Localizer(locales, "zh-CN"));
                using (var session = new DesktopSession(model, new ShellCatalog(files), true))
                {
                    await session.Start();
                    var desktop = app.Windows.OfType<DesktopWindow>().First(w => w.Loose && w.Monitor.Primary);
                    var status = new TextBlock { Margin = new Thickness(30), FontSize = 18, TextWrapping = TextWrapping.Wrap };
                    var window = new Window { Title = "MAC UI native menu verification", Width = 900, Height = 600, Content = status, WindowStartupLocation = WindowStartupLocation.CenterScreen };
                    int opened = 0, changes = 0;
                    Action update = delegate { status.Text = "Right-click this window to open the Windows desktop menu.\n\nMenus opened: " + opened + "\nMAC UI setting changes: " + changes + "\nGrid visible: " + Json.Flag(model.Data, "showGrid") + "\nTest configuration: " + directory; };
                    model.Changed += delegate { changes++; update(); };
                    window.MouseRightButtonUp += delegate {
                        try { ShellMenu.Background(window, model.Text["native.desktop_menu"], session.DesktopCommands(desktop)); opened++; update(); Console.WriteLine("MENU_CLOSED=" + opened); }
                        catch (Exception error) { Console.Error.WriteLine(error); status.Text = error.ToString(); exitCode = 1; }
                    };
                    window.Closed += delegate { session.RequestStop(); };
                    update(); window.Show();
                    var closed = new System.Threading.Tasks.TaskCompletionSource<bool>();
                    window.Closed += delegate { closed.TrySetResult(true); };
                    await closed.Task;
                }
            }
            catch (Exception error) { Console.Error.WriteLine(error); exitCode = 1; app.Shutdown(); }
        }));
        app.Run();
        Console.WriteLine("MENU_UI_EXIT=" + exitCode);
        return exitCode;
    }
}
