using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Interop;
using MacUI.Desktop.Native;

internal static class VisualTests
{
    internal static int Run(string locales)
    {
        string root = Path.Combine(Path.GetTempPath(), "macui-visual-tests-" + Guid.NewGuid().ToString("N"));
        string files = Path.Combine(root, "files"); Directory.CreateDirectory(files);
        for (int i = 0; i < 40; i++) File.WriteAllText(Path.Combine(files, "Item " + i.ToString("00") + ".txt"), "native UI test");
        var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        int code = 0;
        app.DispatcherUnhandledException += delegate(object sender, System.Windows.Threading.DispatcherUnhandledExceptionEventArgs e) {
            Console.Error.WriteLine(e.Exception); e.Handled = true; code = 1; app.Shutdown();
        };
        app.Dispatcher.BeginInvoke(new Action(async delegate {
            try
            {
                var model = new DesktopModel(new LayoutStore(Path.Combine(root, "config")), new Localizer(locales, "zh-CN"));
                model.Data["arrangeMode"] = "category";
                model.Data["iconSize"] = 48;
                using (var session = new DesktopSession(model, new ShellCatalog(files), true))
                {
                    await session.Start();
                    var window = app.Windows.OfType<DesktopWindow>().First(w => !w.Loose);
                    window.UpdateLayout(); await Task.Delay(100);
                    window.Place(new Point(200, 100), new Size(280, 330));
                    window.UpdateLayout(); await Task.Delay(100);
                    if (Canvas.GetTop(window.Tiles[0]) != Canvas.GetTop(window.Tiles[2])) throw new Exception("A 280 DIP organizer must fit three 48 DIP icons without scrollbar reservation");
                    var desktopWindows = app.Windows.Cast<Window>().Where(w => w is DesktopWindow || w is DesktopToolbar).ToArray();
                    var ordinary = new Window { Title = "MAC UI window interaction test", Width = 440, Height = 300, Content = new Button { Content = "Window interaction" } };
                    try
                    {
                        ordinary.Show(); await Task.Delay(100);
                        var ordinaryButton = (Button)ordinary.Content;
                        ordinaryButton.Focus();
                        var focused = System.Windows.Input.Keyboard.FocusedElement;
                        var before = window.Tiles[0];
                        session.SetAppearance("dark");
                        model.Notify(); session.Refresh();
                        await Task.Delay(220);
                        if (System.Windows.Input.Keyboard.FocusedElement != focused || window.IsActive)
                            throw new Exception("Desktop refresh or dark appearance changed the focused application");
                        var label = Descendants(before).OfType<TextBlock>().First();
                        if (window.Tiles[0] != before || ((SolidColorBrush)label.Foreground).Color.R < 230)
                            throw new Exception("Dark appearance must update retained desktop labels");
                        var fill = ((SolidColorBrush)((Border)window.Content).Background).Color;
                        if (fill.R != 0 || fill.G != 0 || fill.B != 0 || fill.A >= 190 || fill.A <= 100)
                            throw new Exception("Dark surface must match the label contrast");
                        session.SetAppearance("auto");
                        var appsLight = Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1);
                        if (Glass.Dark != Equals(appsLight, 0)) throw new Exception("Automatic appearance must follow the Windows app theme");
                        session.SetAppearance("light");
                        if (((SolidColorBrush)label.Foreground).Color.R > 60) throw new Exception("Light appearance did not return");
                        Console.WriteLine("PASS: live dark/light/automatic appearance and foreground preservation");
                        var mapped = Path.Combine(root, "offline");
                        var mappedId = model.AddBox("Mapped", "folder", mapped);
                        session.Refresh();
                        for (int i = 0; i < 60 && !model.Catalog.Errors.ContainsKey(mapped); i++) await Task.Delay(50);
                        if (!model.Catalog.Errors.ContainsKey(mapped)) throw new Exception("An unavailable mapping must have an inline error");
                        Directory.CreateDirectory(mapped);
                        File.WriteAllText(Path.Combine(mapped, "restored.txt"), "test");
                        for (int i = 0; i < 145 && !model.Catalog.Folders.ContainsKey(mapped); i++) await Task.Delay(250);
                        var mappedWindow = app.Windows.OfType<DesktopWindow>().Single(w => w.Group.Id == mappedId);
                        if (mappedWindow.Group.Error != null || mappedWindow.Tiles.Count != 1)
                            throw new Exception("Folder retry must recover without explicit refresh");
                        File.WriteAllText(Path.Combine(mapped, "watched.txt"), "test 2");
                        for (int i = 0; i < 60 && mappedWindow.Tiles.Count != 2; i++) await Task.Delay(50);
                        if (mappedWindow.Tiles.Count != 2 || System.Windows.Input.Keyboard.FocusedElement != focused)
                            throw new Exception("Folder updates must keep the active application focused");
                        model.Dissolve(mappedWindow.Group); await Task.Delay(400);
                        if (model.Catalog.Folders.ContainsKey(mapped)) throw new Exception("Unmapped folder must leave the catalog");
                        Console.WriteLine("PASS: automatic mapped folder recovery, live changes, unmapping and focus");
                        foreach (var desktop in desktopWindows)
                        {
                            long style = Win32.GetWindowLongPtr(new WindowInteropHelper(desktop).Handle, -20).ToInt64();
                            if (desktop.ShowInTaskbar || (style & 0x80) == 0 || (style & 0x40000) != 0) throw new Exception("Desktop surfaces must stay out of taskbar and Alt+Tab");
                            desktop.Activate(); await Task.Delay(60);
                            var order = new List<IntPtr>();
                            for (IntPtr hwnd = Win32.GetTopWindow(IntPtr.Zero); hwnd != IntPtr.Zero; hwnd = Win32.GetWindow(hwnd, 2)) order.Add(hwnd);
                            int appIndex = order.IndexOf(new WindowInteropHelper(ordinary).Handle);
                            if (desktopWindows.Any(w => order.IndexOf(new WindowInteropHelper(w).Handle) <= appIndex)) throw new Exception("Desktop surfaces must remain below ordinary application windows after activation");
                        }
                    }
                    finally { ordinary.Close(); }
                    string settingsMessage = null;
                    session.Send += delegate(string type, object payload) { settingsMessage = type; };
                    int windowCount = app.Windows.Count;
                    session.OpenSettings();
                    if (settingsMessage != "open-settings" || app.Windows.Count != windowCount) throw new Exception("Desktop settings must open the main settings page through the host");
                    var original = window.Tiles.ToArray();
                    var dragData = new DataObject();
                    dragData.SetData(DataFormats.FileDrop, new[] { original[0].Entry.Path });
                    dragData.SetData(DesktopSession.DragFormat, "test-selection", false);
                    var nativeDrag = ShellDragImage.CreateDataObject(dragData);
                    try
                    {
                        ShellDragImage.Attach(nativeDrag, original[0], new Point(20, 20), window.Monitor.Scale);
                        var wrapped = new DataObject(nativeDrag);
                        if (!wrapped.GetDataPresent("DragImageBits")) throw new Exception("Windows must receive the native drag image format");
                        if (((string[])wrapped.GetData(DataFormats.FileDrop))[0] != original[0].Entry.Path) throw new Exception("The drag image must preserve the native file-drop payload");
                        if (!Equals(wrapped.GetData(DesktopSession.DragFormat, false), "test-selection")) throw new Exception("Shell drag data must preserve the internal selection token");
                        using (var target = new ShellDragImage()) { target.Enter(window.Handle, wrapped, DragDropEffects.Move); target.Over(DragDropEffects.Copy); target.Leave(); }
                    }
                    finally { Win32.Release(nativeDrag); }
                    model.Patch(new Dictionary<string, object> { { "glassTransparency", 96 }, { "glassBlur", 75 } });
                    if (!original.SequenceEqual(window.Tiles)) throw new Exception("Material changes must preserve all icon controls");
                    var scroll = Descendants(window).OfType<ScrollViewer>().First();
                    scroll.RaiseEvent(new System.Windows.Input.MouseWheelEventArgs(System.Windows.Input.Mouse.PrimaryDevice, Environment.TickCount, -120) { RoutedEvent = System.Windows.Input.Mouse.MouseWheelEvent });
                    window.UpdateLayout(); await Task.Delay(60);
                    if (scroll.VerticalOffset <= 0) throw new Exception("Native mouse wheel input must scroll the organizer");
                    scroll.ScrollToVerticalOffset(180); window.UpdateLayout(); await Task.Delay(60);
                    var bar = Descendants(scroll).OfType<GlassScrollBar>().First();
                    if (scroll.VerticalOffset < 100 || bar.Opacity < 0.9) throw new Exception("Scroll activity must reveal the glass thumb");
                    await Task.Delay(1500);
                    if (bar.Opacity > 0.01) throw new Exception("The glass thumb must disappear after inactivity");
                    for (int cycle = 0; cycle < 4; cycle++)
                    {
                        session.SetAppearance(cycle % 2 == 0 ? "dark" : "light");
                        var menu = Glass.Menu(session); var parent = new MenuItem { Header = "Submenu" };
                        parent.Items.Add(Glass.Item("Item", delegate { })); menu.Items.Add(parent);
                        menu.PlacementTarget = window; menu.IsOpen = true; await Task.Delay(80);
                        parent.IsSubmenuOpen = true; await Task.Delay(80);
                        if (((SolidColorBrush)parent.Foreground).Color != Glass.Ink.Color ||
                            ((SolidColorBrush)((MenuItem)parent.Items[0]).Foreground).Color != Glass.Ink.Color)
                            throw new Exception("Nested menu ink does not match the active theme");
                        parent.IsSubmenuOpen = false; await Task.Delay(80);
                        menu.IsOpen = false; await Task.Delay(250);
                    }
                    if (!original.SequenceEqual(window.Tiles)) throw new Exception("Menus must preserve desktop icon instances");
                    session.SetAppearance("dark");
                    window.Activate();
                    var selected = window.Tiles[0];
                    selected.Focus(); session.Select(window, selected, false, false);
                    var panel = new StackPanel();
                    var field = Dialogs.Field(panel, "Name", selected.Entry.Name);
                    var choices = new ListBox { ItemsSource = new[] { "First", "Second" } }; panel.Children.Add(choices);
                    var dialog = Dialogs.Create(window, "Test", panel, model.Text, delegate { });
                    bool fieldFocus = false;
                    dialog.ContentRendered += delegate {
                        field.Focus(); field.SelectAll();
                        model.Notify();
                        fieldFocus = field.IsKeyboardFocused && field.SelectionLength == field.Text.Length;
                        dialog.DialogResult = false;
                    };
                    dialog.ShowDialog();
                    if (!fieldFocus || field.Foreground != Glass.Ink || choices.Foreground != Glass.Ink || field.Background != Glass.Input)
                        throw new Exception("A focused editor must retain selection and theme colors during refresh");
                    session.SetAppearance("light");
                    Console.WriteLine("PASS: keyboard focus in the editor, dark fields and nested menus");
                    window.Update(new DesktopGroup { Id = window.Group.Id, Title = window.Group.Title, Kind = "manual", Items = window.Group.Items.Take(3).ToList() });
                    window.Place(new Point(200, 100), new Size(280, 600));
                    window.UpdateLayout(); await Task.Delay(60);
                    window.Activate();
                    var headerButton = Descendants(window).OfType<Button>().First();
                    var key = new System.Windows.Input.KeyEventArgs(System.Windows.Input.Keyboard.PrimaryDevice, PresentationSource.FromVisual(window),
                        Environment.TickCount, System.Windows.Input.Key.Enter) { RoutedEvent = UIElement.PreviewKeyDownEvent };
                    headerButton.RaiseEvent(key);
                    if (key.Handled) throw new Exception("Header controls must receive their own keyboard input");
                    session.Selected.Add("other-folder");
                    var escape = new System.Windows.Input.KeyEventArgs(System.Windows.Input.Keyboard.PrimaryDevice, PresentationSource.FromVisual(window),
                        Environment.TickCount, System.Windows.Input.Key.Escape) { RoutedEvent = UIElement.PreviewKeyDownEvent };
                    window.Tiles[0].RaiseEvent(escape);
                    if (!escape.Handled || session.Selected.Count != 0) throw new Exception("Escape must clear desktop selection");
                    var blank = window.InputHitTest(new Point(80, window.ActualHeight - 60)) as UIElement;
                    if (blank != window.Icons) throw new Exception("The icon canvas must cover blank space below its final row");
                    var press = new System.Windows.Input.MouseButtonEventArgs(System.Windows.Input.Mouse.PrimaryDevice, Environment.TickCount, System.Windows.Input.MouseButton.Left) { RoutedEvent = UIElement.PreviewMouseLeftButtonDownEvent, Source = blank };
                    window.RaiseEvent(press);
                    if (!press.Handled) throw new Exception("Blank space below the final icon row must enter the selection handler");
                    window.RaiseEvent(new System.Windows.Input.MouseButtonEventArgs(System.Windows.Input.Mouse.PrimaryDevice, Environment.TickCount, System.Windows.Input.MouseButton.Left) { RoutedEvent = UIElement.PreviewMouseLeftButtonUpEvent });
                    if (window.IsMouseCaptured) throw new Exception("Completing marquee selection must release mouse capture");
                    string preview = Environment.GetEnvironmentVariable("MACUI_DESKTOP_PREVIEW");
                    if (!String.IsNullOrEmpty(preview)) await RenderOrganizer(session, window, root, preview);
                    Console.WriteLine("PASS: native desktop layering, taskbar visibility, settings navigation, full-width icons, material updates, scrollbar activity, menu lifecycle and blank-body selection input");
                }
            }
            catch (Exception error) { Console.Error.WriteLine(error); code = 1; }
            finally { app.Shutdown(); }
        }));
        try { app.Run(); return code; }
        finally { Directory.Delete(root, true); }
    }
    private static async Task RenderOrganizer(DesktopSession session, DesktopWindow window, string root, string output)
    {
        string sample = Path.Combine(root, "organizer");
        Directory.CreateDirectory(sample);
        foreach (var name in new[] { "设计稿", "参考图片", "工作资料", "归档" }) Directory.CreateDirectory(Path.Combine(sample, name));
        foreach (var name in new[] { "任务.txt", "月报.pdf", "清单.xlsx", "素材.zip" }) File.WriteAllText(Path.Combine(sample, name), "");
        session.SetAppearance("dark");
        window.Place(new Point(200, 100), new Size(360, 272));
        window.Update(new DesktopGroup { Id = "preview", Title = "项目文件", Kind = "manual",
            Items = ShellCatalog.ReadFolder(sample, false).OrderByDescending(file => file.IsDirectory).ToList() });
        window.UpdateLayout();
        for (int i = 0; i < 80 && Descendants(window).OfType<Image>().Any(img => img.Source == null); i++) await Task.Delay(50);
        if (Descendants(window).OfType<Image>().Count(img => img.Source != null) < 8) throw new Exception("Organizer icons are incomplete");
        var scene = new DrawingVisual();
        using (var drawing = scene.RenderOpen())
        {
            var wallpaper = new LinearGradientBrush(Color.FromRgb(75, 93, 170), Color.FromRgb(48, 105, 158), 30);
            wallpaper.GradientStops.Add(new GradientStop(Color.FromRgb(53, 149, 165), 0.27));
            wallpaper.GradientStops.Add(new GradientStop(Color.FromRgb(229, 167, 128), 0.56));
            wallpaper.GradientStops.Add(new GradientStop(Color.FromRgb(135, 81, 144), 0.8));
            drawing.DrawRectangle(wallpaper, null, new Rect(0, 0, 416, 328));
            drawing.DrawRectangle(new VisualBrush((Visual)window.Content), null, new Rect(28, 28, 360, 272));
        }
        var bitmap = new RenderTargetBitmap(832, 656, 192, 192, PixelFormats.Pbgra32);
        bitmap.Render(scene);
        var png = new PngBitmapEncoder(); png.Frames.Add(BitmapFrame.Create(bitmap));
        using (var stream = new FileStream(output, FileMode.CreateNew)) png.Save(stream);
    }
    private static IEnumerable<DependencyObject> Descendants(DependencyObject element)
    {
        for (int index = 0; index < VisualTreeHelper.GetChildrenCount(element); index++)
        {
            var child = VisualTreeHelper.GetChild(element, index); yield return child;
            foreach (var nested in Descendants(child)) yield return nested;
        }
    }
}
