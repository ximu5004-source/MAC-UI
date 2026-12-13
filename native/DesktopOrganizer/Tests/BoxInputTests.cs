using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Collections.Generic;
using MacUI.Desktop.Native;

internal static class BoxInputTests
{
    [DllImport("user32")] private static extern IntPtr WindowFromPoint(Win32.POINT point);
    private static bool OwnsPixel(DesktopWindow box, int x, int y)
    {
        var point = box.PointToScreen(new Point(x, y));
        return WindowFromPoint(new Win32.POINT { X = (int)point.X, Y = (int)point.Y }) == box.Handle;
    }
    private static void Check(bool condition, string message)
    { if (!condition) throw new Exception(message); }
    private static async Task ShowForHitTest(DesktopSession session, DesktopWindow box)
    {
        box.UpdateLayout();
        await Task.Delay(180);
        // The desktop guard normally keeps every organizer behind other applications.
        session.Restacking = true;
        try { Win32.SetWindowPos(box.Handle, new IntPtr(-1), 0, 0, 0, 0, 0x13); }
        finally { session.Restacking = false; }
        Check(OwnsPixel(box, (int)box.ActualWidth - 27, 22), "Organizer controls are in front during the hit test");
    }
    internal static int Run()
    {
        string root = Path.Combine(Path.GetTempPath(), "macui-box-input-" + Guid.NewGuid().ToString("N"));
        var files = Directory.CreateDirectory(Path.Combine(root, "files"));
        var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        int code = 0;
        app.DispatcherUnhandledException += delegate(object sender, System.Windows.Threading.DispatcherUnhandledExceptionEventArgs e) {
            Console.Error.WriteLine(e.Exception); e.Handled = true; code = 1; app.Shutdown();
        };
        app.Dispatcher.BeginInvoke(new Action(async delegate {
            try
            {
                var model = new DesktopModel(new LayoutStore(Path.Combine(root, "config")),
                    new Localizer(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "desktop-locales.json"), "zh-CN"));
                model.Data["layoutLocked"] = false;
                model.Data["glassTransparency"] = 100;
                model.Data["glassBlur"] = 0;
                string id = model.AddBox("拖动测试", "manual", "");
                using (var session = new DesktopSession(model, new ShellCatalog(files.FullName), true))
                {
                    await session.Start();
                    var box = app.Windows.OfType<DesktopWindow>().Single(w => w.Group.Id == id);
                    box.Place(new Point(240, 190), new Size(340, 250));
                    await ShowForHitTest(session, box);
                    bool header = OwnsPixel(box, 180, 20), body = OwnsPixel(box, 150, 118);
                    Console.WriteLine("100% transparency: header={0}, body={1}, button={2}", header, body, OwnsPixel(box, 313, 22));
                    Check(header && body, "Transparent organizer pixels must receive native mouse input");
                    session.SetAppearance("dark"); await ShowForHitTest(session, box);
                    Check(OwnsPixel(box, 180, 20), "Dark organizer must receive header drags");
                    session.SetAppearance("light");
                    foreach (bool locked in new[] { true, false })
                    {
                        model.Patch(new Dictionary<string, object> { { "layoutLocked", locked } });
                        box.Place(new Point(240, 190), new Size(340, 250));
                        box.UpdateLayout();
                        var origin = box.PointToScreen(new Point(180, 20));
                        var press = new MouseButtonEventArgs(Mouse.PrimaryDevice, Environment.TickCount, MouseButton.Left) {
                            RoutedEvent = UIElement.MouseLeftButtonDownEvent
                        };
                        var headerPanel = ((Grid)((Border)box.Content).Child).Children.OfType<DockPanel>().Single();
                        headerPanel.RaiseEvent(press);
                        Check((session.MovingBox == box) == !locked, "Header must follow the layout lock");
                        box.EndBoxMove(false);
                        Check(box.BeginBoxMove(origin) == !locked, "Capture follows the lock state");
                        if (locked) continue;
                        var dragged = new Point(origin.X + 94 * box.Monitor.Scale, origin.Y + 68 * box.Monitor.Scale);
                        box.MoveBox(dragged);
                        Check(box.IsMouseCaptured && Math.Abs(box.PointToScreen(new Point(180, 20)).X - dragged.X) < 2, "Box follows pointer");
                        box.EndBoxMove(true);
                        var saved = new DesktopModel(new LayoutStore(model.Store.DirectoryPath), model.Text);
                        var position = saved.Position(id, box.Monitor, new Point());
                        Check(Math.Abs(position.X - 334) < 2 && Math.Abs(position.Y - 258) < 2, "Moved position persisted");
                        Check(!box.IsMouseCaptured && session.MovingBox == null, "Releasing clears capture");
                        Check(box.BeginBoxMove(dragged), "Second drag starts");
                        box.MoveBox(origin); box.EndBoxMove(false);
                        Check(Math.Abs(box.PointToScreen(new Point(180, 20)).X - dragged.X) < 2, "Cancel restores the last position");
                    }
                    Console.WriteLine("PASS: locked, unlocked, drag tracking, saved geometry and cancellation");
                    var headerButtons = ((Grid)((Border)box.Content).Child).Children.OfType<DockPanel>().Single().Children.OfType<Button>().ToArray();
                    var more = headerButtons[0];
                    var collapse = headerButtons[1];
                    double expandedHeight = box.Height;
                    collapse.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                    Check(box.Height == 48, "Collapse the box");
                    var foldedStart = box.PointToScreen(new Point(180, 20));
                    Check(box.BeginBoxMove(foldedStart), "Folded title accepts drags");
                    box.MoveBox(foldedStart + new Vector(80, 50)); box.EndBoxMove(true);
                    collapse.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                    Check(Math.Abs(box.Height - expandedHeight) < 2, "Moving a folded box preserves its expanded height");
                    var start = box.PointToScreen(new Point(180, 20));
                    Check(box.BeginBoxMove(start), "Begin a drag before locking");
                    box.MoveBox(start + new Vector(100, 50));
                    model.Patch(new Dictionary<string, object> { { "layoutLocked", true } });
                    box.EndBoxMove(true);
                    Check((box.PointToScreen(new Point(180, 20)) - start).Length < 2 && !box.IsMouseCaptured, "Locking cancels a drag");
                    model.Patch(new Dictionary<string, object> { { "layoutLocked", false } });
                    ContextMenu popup = null;
                    EventManager.RegisterClassHandler(typeof(ContextMenu), ContextMenu.OpenedEvent,
                        new RoutedEventHandler(delegate(object sender, RoutedEventArgs e) { popup = (ContextMenu)sender; }));
                    for (int i = 0; i < 3; i++)
                    {
                        var timer = Stopwatch.StartNew();
                        more.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                        await System.Windows.Threading.Dispatcher.Yield(System.Windows.Threading.DispatcherPriority.ContextIdle);
                        Check(popup != null && popup.IsOpen, "Organizer menu is open");
                        Console.WriteLine("Box menu {0} time to idle: {1}ms", i + 1, timer.ElapsedMilliseconds);
                        popup.IsOpen = false; popup = null; await Task.Delay(200);
                    }
                    var toolbar = app.Windows.OfType<DesktopToolbar>().First();
                    var controls = ((StackPanel)((Border)toolbar.Content).Child).Children.OfType<Button>().ToArray();
                    int before = model.Boxes.Count();
                    foreach (int index in new[] { 2, 0, 1, 2 })
                    {
                        var timer = Stopwatch.StartNew();
                        controls[index].RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                        await System.Windows.Threading.Dispatcher.Yield(System.Windows.Threading.DispatcherPriority.ContextIdle);
                        Console.WriteLine("Toolbar {0} time to idle: {1}ms", new[] { "organize", "create", "menu" }[index], timer.ElapsedMilliseconds);
                        if (index == 0) Check(model.Categorized && Json.Text(model.Organization, "strategy") == "deskgo", "Organize by category");
                        if (index == 1) Check(model.Boxes.Count() == before + 1, "Create adds a box");
                        if (index == 2)
                        {
                            Check(popup != null && popup.IsOpen, "Toolbar menu is open");
                            popup.IsOpen = false; popup = null;
                        }
                        await Task.Delay(200);
                    }
                    foreach (var blur in new[] { 50, 0, 75, 0 })
                    {
                        model.Patch(new Dictionary<string, object> { { "glassBlur", blur } });
                        await Task.Delay(120);
                        var handles = app.Windows.OfType<DesktopWindow>().Where(w => !w.Loose).Select(w => w.Handle).ToArray();
                        var hosts = new List<IntPtr>();
                        for (IntPtr hwnd = Win32.GetTopWindow(IntPtr.Zero); hwnd != IntPtr.Zero; hwnd = Win32.GetWindow(hwnd, 2))
                            if (NativeGlass.IsHost(hwnd)) hosts.Add(hwnd);
                        Check(hosts.Count == (blur == 0 ? 0 : handles.Length + app.Windows.OfType<DesktopToolbar>().Count()), "Active glass surfaces follow the blur setting");
                    }
                    box.Place(new Point(240, 190), new Size(460, 330));
                    await ShowForHitTest(session, box);
                    Check(OwnsPixel(box, 410, 300), "An expanded box receives input beyond its former blur region");
                    Console.WriteLine("PASS: native input, toolbar actions, blur toggling and resize");
                }
            }
            catch (Exception error) { Console.Error.WriteLine(error); code = 1; }
            finally { app.Shutdown(); }
        }));
        try { app.Run(); return code; }
        finally { Directory.Delete(root, true); }
    }
}
