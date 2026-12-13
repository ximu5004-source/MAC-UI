using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Interop;
using System.Windows.Threading;
using System.Runtime.InteropServices;
using MacUI.Desktop.Native;

internal static class DesktopCardsTests
{
    private static IEnumerable<T> Find<T>(DependencyObject root) where T : DependencyObject
    {
        if (root is T) yield return (T)root;
        for (int n = 0; n < VisualTreeHelper.GetChildrenCount(root); n++)
            foreach (var child in Find<T>(VisualTreeHelper.GetChild(root, n))) yield return child;
    }
    private static void Verify(bool value, string name)
    { if (!value) throw new Exception(name); }
    private static void Layout(DesktopCards cards)
    {
        cards.Measure(new Size(600, 600));
        cards.Arrange(new Rect(0, 0, 600, 600));
        cards.UpdateLayout();
    }
    [DllImport("user32.dll")] private static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] private static extern bool ScreenToClient(IntPtr window, ref Win32.POINT point);
    private static void Pump()
    {
        var loop = new DispatcherFrame();
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(70) };
        timer.Tick += delegate { timer.Stop(); loop.Continue = false; };
        timer.Start(); Dispatcher.PushFrame(loop);
    }
    private static void DragCard(DesktopCards cards, Border card, Window host)
    {
        var start = card.PointToScreen(new Point(card.ActualWidth - 12, card.ActualHeight - 12));
        var end = new Point(start.X - 72, start.Y + 38);
        Win32.POINT previous; Win32.GetCursorPos(out previous);
        var handle = new WindowInteropHelper(host).Handle;
        Action<uint, int, Point> send = delegate(uint message, int buttons, Point at) {
            var pt = new Win32.POINT { X = (int)at.X, Y = (int)at.Y };
            SetCursorPos(pt.X, pt.Y);
            ScreenToClient(handle, ref pt);
            Win32.PostMessage(handle, message, new IntPtr(buttons), new IntPtr((pt.Y << 16) | (pt.X & 0xffff)));
            Pump();
        };
        try
        {
            send(0x200, 0, start);
            send(0x201, 1, start);
            send(0x200, 1, end);
        }
        finally { send(0x202, 0, end); SetCursorPos(previous.X, previous.Y); }
    }
    internal static int Run(string output)
    {
        string config = Path.Combine(Path.GetTempPath(), "macui-widget-test-" + Guid.NewGuid().ToString("N"));
        var app = new Application();
        try
        {
            var store = new LayoutStore(config);
            var locale = new Localizer(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "desktop-locales.json"), "zh-CN");
            var model = new DesktopModel(store, locale);
            using (var session = new DesktopSession(model, new ShellCatalog(config), true))
            {
                var monitor = new DesktopMonitor { Primary = true, Scale = 1, Id = "fixture", Work = new Win32.RECT { Right = 1200, Bottom = 800 } };
                var owner = new DesktopWindow(session, monitor, new DesktopGroup { Id = "all" }, true);
                var widgets = Find<DesktopCards>((DependencyObject)owner.Content).Single();
                widgets.Refresh();
                Verify(widgets.Visibility == Visibility.Collapsed, "existing desktop starts without cards");
                var menu = session.DesktopCommands(owner).Single(m => m.Title == "桌面小组件");
                Verify(menu.Children.Length == 4 && menu.Children.Any(c => c.Title == "时钟"), "four independent desktop controls");
                foreach (var command in menu.Children) command.Action();
                var settings = Json.Map(store.Data, "desktopWidgets");
                settings["city"] = "上海";
                settings["forecast"] = WidgetWeather.ParseForecast(Json.Parse("{\"current\":{\"temperature_2m\":12,\"weather_code\":3},\"daily\":{\"temperature_2m_max\":[14],\"temperature_2m_min\":[8]}}"));
                Verify(WidgetWeather.Condition(3) == "cloud" && WidgetWeather.Condition(96) == "storm", "WMO conditions");
                widgets.AddTask("  整理今天的设计稿  "); widgets.AddTask("确认项目进度"); widgets.Refresh(); Layout(widgets);
                Verify(Find<TextBlock>(widgets).Any(label => label.Text == "12°"), "cached weather rendered");
                var clockFrame = widgets.Children.OfType<Border>().Single(b => Equals(b.Tag, "clock"));
                Verify(Find<TextBlock>(clockFrame).Any(text => text.Text.Contains(":")), "clock shows local time");
                Verify(Math.Abs(Find<ProgressBar>(clockFrame).Single().Value - DateTime.Now.TimeOfDay.TotalHours) < .02, "day progress follows local time");
                var first = Find<CheckBox>(widgets).First(); first.IsChecked = true;
                first.RaiseEvent(new RoutedEventArgs(CheckBox.ClickEvent));
                var disk = Json.Map(new LayoutStore(config).Data, "desktopWidgets");
                Verify(Json.Array(disk, "items").OfType<Dictionary<string, object>>().Any(t => Json.Flag(t, "done") && Json.Text(t, "text") == "整理今天的设计稿"), "completion survives reload");
                widgets.Refresh(); Layout(widgets);
                var bounds = widgets.Children.Cast<Border>().Select(card => new Rect(
                    card.TranslatePoint(new Point(), widgets), card.RenderSize)).ToArray();
                Verify(widgets.Children.Cast<Border>().All(card => Canvas.GetLeft(card) % DesktopLayout.BoxGrid == 0
                    && Canvas.GetTop(card) % DesktopLayout.BoxGrid == 0), "default and wrapped cards share the desktop grid");
                Verify(DesktopLayout.GridCoordinate(999, 357, true) == 340
                    && DesktopLayout.GridCoordinate(-5, 357, true) == 0
                    && DesktopLayout.GridCoordinate(99, -10, true) == 0, "edge cells stay on-grid and on-screen");
                for (int i = 0; i < bounds.Length; i++)
                    for (int j = i + 1; j < bounds.Length; j++)
                        Verify(!bounds[i].IntersectsWith(bounds[j]), "all four cards start without overlap");
                Directory.CreateDirectory(output);
                var image = new RenderTargetBitmap(600, 600, 96, 96, PixelFormats.Pbgra32);
                image.Render(widgets); var png = new PngBitmapEncoder(); png.Frames.Add(BitmapFrame.Create(image));
                using (var target = File.Create(Path.Combine(output, "desktop-cards.png"))) png.Save(target);
                session.SetAppearance("dark"); Layout(widgets);
                Verify(Find<TextBlock>(clockFrame).All(t => ((SolidColorBrush)t.Foreground).Color.R >= 230), "clock uses light text");
                var tint = ((SolidColorBrush)clockFrame.Background).Color;
                Verify(tint.R == 0 && tint.G == 0 && tint.B == 0 && tint.A > 100 && tint.A < 190, "black translucent clock");
                Verify(Glass.Sky.GradientStops.All(s => s.Color == tint), "weather shares the dark material");
                var dark = new RenderTargetBitmap(600, 600, 96, 96, PixelFormats.Pbgra32);
                dark.Render(widgets); png = new PngBitmapEncoder(); png.Frames.Add(BitmapFrame.Create(dark));
                using (var target = File.Create(Path.Combine(output, "desktop-cards-dark.png"))) png.Save(target);
                var scene = new DrawingVisual();
                using (var drawing = scene.RenderOpen())
                {
                    var wallpaper = new LinearGradientBrush(Colors.SlateBlue, Colors.LightSkyBlue, 30);
                    wallpaper.GradientStops.Add(new GradientStop(Color.FromRgb(64, 145, 164), 0.28));
                    wallpaper.GradientStops.Add(new GradientStop(Color.FromRgb(231, 167, 126), 0.57));
                    wallpaper.GradientStops.Add(new GradientStop(Color.FromRgb(120, 75, 150), 0.80));
                    drawing.DrawRectangle(wallpaper, null, new Rect(0, 0, 548, 466));
                    drawing.DrawImage(dark, new Rect(-59, -39, 600, 600));
                }
                var preview = new RenderTargetBitmap(548, 466, 96, 96, PixelFormats.Pbgra32);
                preview.Render(scene); png = new PngBitmapEncoder(); png.Frames.Add(BitmapFrame.Create(preview));
                using (var target = File.Create(Path.Combine(output, "desktop-cards-preview.png"))) png.Save(target);
                session.SetAppearance("light");
                if (Environment.GetEnvironmentVariable("MACUI_TEST_RENDER_ONLY") == "1")
                { Console.WriteLine("PASS: desktop widget appearance and task persistence"); return 0; }
                var remove = Find<Button>(widgets).First(b => AutomationProperties.GetName(b) == "删除待办");
                remove.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                Verify(Json.Array(Json.Map(new LayoutStore(config).Data, "desktopWidgets"), "items").Count == 1, "delete survives reload");
                var root = (Panel)owner.Content;
                root.Children.Remove(widgets);
                var host = new Window { Content = widgets, Width = 600, Height = 600, Topmost = true,
                    WindowStartupLocation = WindowStartupLocation.CenterScreen, ShowInTaskbar = false };
                host.Show(); host.Activate(); Pump();
                try {
                    var weather = widgets.Children.OfType<Border>().Single(b => Equals(b.Tag, "weather"));
                    var tasks = widgets.Children.OfType<Border>().Single(b => Equals(b.Tag, "tasks"));
                    double beforeX = Canvas.GetLeft(weather), beforeY = Canvas.GetTop(weather), tasksY = Canvas.GetTop(tasks);
                    model.Patch(new Dictionary<string, object> { { "layoutLocked", true } });
                    DragCard(widgets, weather, host);
                    Verify(Canvas.GetLeft(weather) < beforeX && Canvas.GetTop(weather) > beforeY, "card body accepts native drag");
                    Verify(Canvas.GetLeft(weather) % DesktopLayout.BoxGrid == 0 && Canvas.GetTop(weather) % DesktopLayout.BoxGrid == 0, "drag snaps both axes to the visible grid");
                    Verify(Canvas.GetTop(tasks) == tasksY, "sibling card stays in place");
                    var fresh = Json.Map(new LayoutStore(config).Data, "desktopWidgets");
                    var saved = Json.Map(Json.Map(fresh, "positions"), "weather");
                    Verify(Json.Number(saved, "x", -1) == Canvas.GetLeft(weather) && Json.Number(saved, "y", -1) == Canvas.GetTop(weather), "card position saved");
                    var desktopClock = widgets.Children.OfType<Border>().Single(b => Equals(b.Tag, "clock"));
                    double clockX = Canvas.GetLeft(desktopClock), weatherX = Canvas.GetLeft(weather);
                    DragCard(widgets, desktopClock, host);
                    Verify(Canvas.GetLeft(desktopClock) < clockX && Canvas.GetLeft(weather) == weatherX, "clock moves independently");
                    model.Patch(new Dictionary<string, object> { { "snapToGrid", false } });
                    DragCard(widgets, desktopClock, host);
                    Verify(Canvas.GetLeft(desktopClock) % DesktopLayout.BoxGrid != 0 || Canvas.GetTop(desktopClock) % DesktopLayout.BoxGrid != 0, "disabled snapping allows free placement");
                    var free = Json.Map(Json.Map(Json.Map(new LayoutStore(config).Data, "desktopWidgets"), "positions"), "clock");
                    Verify(Json.Number(free, "x", -1) == Canvas.GetLeft(desktopClock) && Json.Number(free, "y", -1) == Canvas.GetTop(desktopClock), "free placement survives reload");
                    model.Patch(new Dictionary<string, object> { { "widgetPositionsLocked", true } });
                    double lockedX = Canvas.GetLeft(desktopClock); DragCard(widgets, desktopClock, host);
                    Verify(Canvas.GetLeft(desktopClock) == lockedX, "widget-specific lock prevents clock drag");
                } finally { host.Content = null; host.Close(); root.Children.Add(widgets); }
                model.Patch(new Dictionary<string, object> { { "tasks", false } });
                Verify(!Json.Flag(Json.Parse(Json.Write(model.Controls())), "tasks") && Json.Flag(settings, "calendar"), "settings patch independent from other cards");
                menu.Children.Single(m => m.Title == "天气").Action(); widgets.Refresh(); Layout(widgets);
                Verify(!Find<TextBlock>(widgets).Any(label => label.Text == "12°"), "disable weather without removing tasks");
                monitor.Primary = false; widgets.Refresh();
                Verify(widgets.Visibility == Visibility.Collapsed, "no duplicate cards on secondary display");
            }
            Console.WriteLine("PASS desktop settings and menu, independent card drag, saved position, layout lock, weather cache, calendar, reminders and monitor ownership.");
            return 0;
        }
        catch (Exception error) { Console.Error.WriteLine(error); return 1; }
        finally { app.Shutdown(); Directory.Delete(config, true); }
    }
}
