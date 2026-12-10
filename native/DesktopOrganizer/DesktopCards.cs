using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;

namespace MacUI.Desktop.Native
{
    internal sealed class DesktopCards : Canvas
    {
        internal static readonly string[] Kinds = { "weather", "tasks", "calendar", "clock" };
        private readonly DesktopWindow owner;
        private readonly DispatcherTimer clock = new DispatcherTimer { Interval = TimeSpan.FromMinutes(1) };
        private DesktopModel Model { get { return owner.Session.Model; } }
        private Dictionary<string, object> Data { get { return Json.Map(Model.Data, "desktopWidgets"); } }
        private string T(string key) { return Model.T("widgets." + key); }
        private string signature, pendingLocation, failedLocation;
        private DateTime nextAttempt;
        private bool closed;
        private Border dragging;
        private TextBlock clockTime, clockDate;
        private ProgressBar dayProgress;
        private Vector grabOffset;
        private Point pressPoint;
        private bool moved;
        private bool? lastSnap;
        private bool SnapToGrid { get { return Json.Flag(Model.Data, "snapToGrid", true); } }
        private const int CardWidth = 246;
        internal DesktopCards(DesktopWindow window)
        {
            owner = window;
            clock.Tick += delegate { clock.Stop(); Refresh(); };
            MouseMove += Drag;
            MouseLeftButtonUp += delegate { EndDrag(); };
            LostMouseCapture += delegate { if (!IsMouseCaptured) EndDrag(); };
            owner.Closed += delegate { closed = true; clock.Stop(); };
        }
        internal void Refresh()
        {
            if (closed) return;
            bool visible = owner.Monitor.Primary && Kinds.Any(k => Json.Flag(Data, k));
            Visibility = visible ? Visibility.Visible : Visibility.Collapsed;
            if (!visible) { clock.Stop(); signature = null; return; }
            if (lastSnap != SnapToGrid) { lastSnap = SnapToGrid; InvalidateArrange(); }
            var now = DateTime.Now;
            if (!clock.IsEnabled)
            {
                clock.Interval = TimeSpan.FromMilliseconds(60000 - now.Second * 1000 - now.Millisecond + 10);
                clock.Start();
            }
            string next = Json.Write(Data) + Model.Text.Language + DateTime.Today.ToString("yyyyMMdd") + failedLocation;
            if (signature != next && dragging == null)
            {
                signature = next;
                Children.Clear();
                clockTime = null; clockDate = null; dayProgress = null;
                if (Json.Flag(Data, "weather")) AddWeather();
                if (Json.Flag(Data, "tasks")) AddTasks();
                if (Json.Flag(Data, "calendar")) AddCalendar();
                if (Json.Flag(Data, "clock")) AddClock();
            }
            if (clockTime != null)
            {
                var culture = CultureInfo.GetCultureInfo(Model.Text.Language);
                clockTime.Text = now.ToString("t", culture);
                clockDate.Text = now.ToString("D", culture);
                dayProgress.Value = now.TimeOfDay.TotalHours;
            }
            if (Json.Flag(Data, "weather")) UpdateWeather();
        }
        protected override Size ArrangeOverride(Size available)
        {
            if (Children.Count == 0) return base.ArrangeOverride(available);
            var positions = Json.Map(Data, "positions");
            const double gap = 8;
            bool snap = SnapToGrid;
            double firstY = DesktopLayout.GridCoordinate(Json.Number(Data, "y", 68),
                available.Height - Children.Cast<Border>().Max(frame => frame.DesiredSize.Height), snap);
            double columnStep = SlotStep(CardWidth + gap, snap);
            var slots = new List<Point>(Children.Count);
            double y = firstY;
            int column = 0;
            foreach (Border frame in Children)
            {
                double height = frame.DesiredSize.Height;
                if (y > firstY && y + height > available.Height) { column++; y = firstY; }
                slots.Add(new Point(column * columnStep, y));
                y += SlotStep(height + gap, snap);
            }
            // Honor the old stack origin where possible, leaving room for wrapped columns.
            double x = Json.Number(Data, "x", Math.Max(12, available.Width * .55 - CardWidth / 2));
            x = DesktopLayout.GridCoordinate(x, available.Width - CardWidth - column * columnStep, snap);
            for (int i = 0; i < Children.Count; i++)
            {
                var frame = (Border)Children[i];
                if (frame == dragging) continue;
                object entry;
                var saved = positions.TryGetValue((string)frame.Tag, out entry) ? entry as Dictionary<string, object> : null;
                var slot = slots[i];
                double left = x + slot.X, top = slot.Y;
                if (saved != null) { left = Json.Number(saved, "x", left); top = Json.Number(saved, "y", top); }
                SetLocation(frame, left, top, available, saved == null && snap);
            }
            return base.ArrangeOverride(available);
        }
        private static double SlotStep(double length, bool snap)
        {
            return snap ? Math.Ceiling(length / DesktopLayout.BoxGrid) * DesktopLayout.BoxGrid : length;
        }
        private static void SetLocation(Border frame, double x, double y, Size available, bool snap)
        {
            double left = DesktopLayout.GridCoordinate(x, available.Width - frame.DesiredSize.Width, snap);
            double top = DesktopLayout.GridCoordinate(y, available.Height - frame.DesiredSize.Height, snap);
            if (GetLeft(frame) != left) SetLeft(frame, left);
            if (GetTop(frame) != top) SetTop(frame, top);
        }
        private void StartDrag(object sender, MouseButtonEventArgs e)
        {
            if (Json.Flag(Data, "positionsLocked") || dragging != null) return;
            var frame = (Border)sender;
            for (var node = e.OriginalSource as DependencyObject; node != null && node != frame;
                node = node is Visual ? VisualTreeHelper.GetParent(node) : LogicalTreeHelper.GetParent(node))
                if (node is ButtonBase || node is Hyperlink || node is ScrollBar || node is Thumb) return;
            if (!CaptureMouse()) return;
            dragging = frame;
            pressPoint = e.GetPosition(this);
            grabOffset = pressPoint - new Point(GetLeft(frame), GetTop(frame));
            moved = false;
            SetZIndex(frame, 1);
            foreach (Border other in Children) if (other != frame) SetZIndex(other, 0);
            e.Handled = true;
        }
        private void Drag(object sender, MouseEventArgs e)
        {
            if (dragging == null) return;
            Point cursor = e.GetPosition(this);
            if (!moved && Math.Abs(cursor.X - pressPoint.X) < SystemParameters.MinimumHorizontalDragDistance
                && Math.Abs(cursor.Y - pressPoint.Y) < SystemParameters.MinimumVerticalDragDistance) return;
            moved = true;
            Point p = cursor - grabOffset;
            SetLocation(dragging, p.X, p.Y, RenderSize, SnapToGrid);
        }
        private void EndDrag()
        {
            if (dragging == null) return;
            var frame = dragging;
            dragging = null;
            if (IsMouseCaptured) ReleaseMouseCapture();
            if (!moved) return;
            var saved = Json.Map(Json.Map(Data, "positions"), (string)frame.Tag);
            saved["x"] = GetLeft(frame); saved["y"] = GetTop(frame);
            Model.Store.Save();
        }
        private StackPanel Card(string kind, Brush surface, Brush ink, out DockPanel header)
        {
            var content = new StackPanel { Margin = new Thickness(14, 9, 14, 12) };
            var frame = GlassControls.Frame(content, false);
            frame.Background = surface; frame.Width = CardWidth; frame.Tag = kind;
            frame.PreviewMouseLeftButtonDown += StartDrag;
            Children.Add(frame);
            header = new DockPanel { LastChildFill = false };
            var grip = Glass.Label(T(kind), 14);
            grip.FontWeight = FontWeights.SemiBold; grip.Foreground = ink; grip.Cursor = Cursors.SizeAll;
            grip.ToolTip = T("move");
            DockPanel.SetDock(grip, Dock.Left); header.Children.Add(grip); content.Children.Add(header);
            return content;
        }
        private Button ActionButton(string caption, string label, Action action)
        {
            var button = Glass.Button(caption, action, true); button.ToolTip = label;
            AutomationProperties.SetName(button, label); return button;
        }
        private void AddWeather()
        {
            DockPanel header;
            var sky = new LinearGradientBrush(Color.FromArgb(239, 68, 114, 151), Color.FromArgb(249, 28, 57, 88), 72);
            var card = Card("weather", sky, Brushes.White, out header);
            var change = ActionButton("⌕", T("choose_city"), ChooseCity);
            change.Foreground = Brushes.White; DockPanel.SetDock(change, Dock.Right); header.Children.Add(change);
            string city = Json.Text(Data, "city");
            var location = Glass.Label(city.Length == 0 ? T("choose_city") : city, 12);
            location.Foreground = Brushes.WhiteSmoke; card.Children.Add(location);
            if (city.Length == 0) { card.Children.Add(Glass.Button(T("choose_city"), ChooseCity)); return; }
            var forecast = Json.Map(Data, "forecast");
            if (forecast.ContainsKey("temperature"))
            {
                var value = Glass.Label(Json.Number(forecast, "temperature", 0).ToString("0") + "°", 36);
                value.Foreground = Brushes.White;
                string kind = WidgetWeather.Condition((int)Json.Number(forecast, "code", -1));
                var conditions = new DockPanel();
                string[] codes = { "clear", "cloud", "fog", "snow", "storm", "rain", "unknown" };
                string[] symbols = { "☀", "☁", "≋", "❄", "ϟ", "☂", "·" };
                var symbol = Glass.Label(symbols[Array.IndexOf(codes, kind)], 34);
                symbol.FontFamily = new FontFamily("Segoe UI Symbol"); symbol.Foreground = Brushes.AliceBlue;
                DockPanel.SetDock(symbol, Dock.Right); conditions.Children.Add(symbol); conditions.Children.Add(value); card.Children.Add(conditions);
                string condition = T(kind);
                var detail = Glass.Label(String.Format(T("range"), condition, Json.Number(forecast, "high", 0), Json.Number(forecast, "low", 0)), 12);
                detail.Foreground = Brushes.White; card.Children.Add(detail);
            }
            var stamp = Json.Number(forecast, "fetchedUtc", 0);
            var status = Glass.Label(failedLocation == city ? T("offline") : stamp == 0 ? T("loading") :
                String.Format(T("updated"), DateTimeOffset.FromUnixTimeSeconds((long)stamp).LocalDateTime.ToString("g")), 10);
            status.Foreground = Brushes.WhiteSmoke; card.Children.Add(status);
            var source = new System.Windows.Documents.Hyperlink(new System.Windows.Documents.Run("Open-Meteo")) {
                NavigateUri = new Uri("https://open-meteo.com/"), Foreground = Brushes.WhiteSmoke };
            source.RequestNavigate += delegate { System.Diagnostics.Process.Start(source.NavigateUri.AbsoluteUri); };
            var credit = new TextBlock { FontSize = 10 }; credit.Inlines.Add(source); card.Children.Add(credit);
        }
        private void AddClock()
        {
            DockPanel header;
            var card = Card("clock", Glass.Brush(242, 237, 244, 248), Glass.Ink, out header);
            clockTime = Glass.Label("", 34); clockTime.FontWeight = FontWeights.SemiBold;
            clockDate = Glass.Label("", 12);
            dayProgress = new ProgressBar { Height = 4, Maximum = 24, Foreground = Glass.Accent,
                Margin = new Thickness(0, 9, 0, 1), ToolTip = T("day_progress") };
            AutomationProperties.SetName(dayProgress, T("day_progress"));
            card.Children.Add(clockTime); card.Children.Add(clockDate); card.Children.Add(dayProgress);
        }
        private async void UpdateWeather()
        {
            string city = Json.Text(Data, "city");
            if (city.Length == 0 || pendingLocation == city || DateTime.UtcNow < nextAttempt) return;
            double age = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - Json.Number(Json.Map(Data, "forecast"), "fetchedUtc", 0);
            if (age >= 0 && age < 1800) return;
            pendingLocation = city;
            try
            {
                var result = await WidgetWeather.Forecast(Json.Number(Data, "lat", 0), Json.Number(Data, "lon", 0));
                if (closed || Json.Text(Data, "city") != city) return;
                Data["forecast"] = result; failedLocation = null; Model.Store.Save();
            }
            catch (Exception) { if (Json.Text(Data, "city") == city) { failedLocation = city; nextAttempt = DateTime.UtcNow.AddMinutes(5); } }
            finally { if (pendingLocation == city) pendingLocation = null; }
            Refresh();
        }
        private void ChooseCity()
        {
            var panel = new StackPanel();
            var field = Dialogs.Field(panel, T("city"), "");
            var results = new ListBox { MaxHeight = 170, DisplayMemberPath = "" };
            var feedback = Glass.Label("", 12);
            bool finished = false; int generation = 0;
            var find = Glass.Button(T("search"), async delegate {
                int ticket = ++generation; results.ItemsSource = null;
                string query = field.Text.Trim(); if (query.Length == 0) return;
                feedback.Text = T("loading");
                try {
                    var list = await WidgetWeather.Search(query, Model.Text.Language);
                    if (finished || ticket != generation) return;
                    results.ItemsSource = list; if (list.Count > 0) results.SelectedIndex = 0;
                    feedback.Text = list.Count == 0 ? T("no_city") : "";
                } catch (Exception) { if (!finished && ticket == generation) feedback.Text = T("offline"); }
            });
            field.TextChanged += delegate { generation++; results.ItemsSource = null; feedback.Text = ""; };
            panel.Children.Add(find); panel.Children.Add(results); panel.Children.Add(feedback);
            var dialog = Dialogs.Create(owner, T("choose_city"), panel, Model.Text, delegate {
                var place = results.SelectedItem as WeatherPlace;
                if (place == null) throw new ArgumentException(T("select_result"));
                Data["city"] = place.Label; Data["lat"] = place.Latitude; Data["lon"] = place.Longitude;
                Data.Remove("forecast"); nextAttempt = DateTime.MinValue; failedLocation = null; Model.Save();
            });
            dialog.Closed += delegate { finished = true; }; dialog.ShowDialog();
        }
        private List<Dictionary<string, object>> Tasks()
        { return Json.Array(Data, "items").OfType<Dictionary<string, object>>().ToList(); }
        private void AddTasks()
        {
            DockPanel header;
            var card = Card("tasks", Glass.Brush(239, 241, 246, 252), Glass.Ink, out header);
            var add = ActionButton("+", T("new_task"), NewTask); DockPanel.SetDock(add, Dock.Right); header.Children.Add(add);
            var items = Tasks();
            if (items.Count == 0) { card.Children.Add(Glass.Label(T("no_tasks"), 12)); return; }
            var rows = new StackPanel();
            foreach (var task in items.OrderBy(i => Json.Flag(i, "done")))
            {
                var row = new DockPanel();
                var remove = ActionButton("×", T("remove"), delegate { items.Remove(task); Data["items"] = items; Model.Save(); });
                DockPanel.SetDock(remove, Dock.Right); row.Children.Add(remove);
                var check = new CheckBox { IsChecked = Json.Flag(task, "done"), VerticalAlignment = VerticalAlignment.Center, Foreground = Glass.Ink };
                var label = Glass.Label(Json.Text(task, "text")); if (check.IsChecked == true) label.TextDecorations = TextDecorations.Strikethrough;
                check.Content = label;
                check.Click += delegate { task["done"] = check.IsChecked == true; Model.Save(); };
                row.Children.Add(check); rows.Children.Add(row);
            }
            card.Children.Add(new ScrollViewer { Content = rows, MaxHeight = 136, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
        }
        internal void AddTask(string input)
        {
            string text = input.Trim();
            if (text.Length == 0 || text.Length > 240) throw new ArgumentException(T("task_title"));
            var items = Tasks();
            items.Add(new Dictionary<string, object> { { "text", text }, { "done", false } });
            Data["items"] = items;
            Model.Save();
        }
        private void NewTask()
        {
            var panel = new StackPanel(); var field = Dialogs.Field(panel, T("task_title"), ""); field.MaxLength = 240;
            var dialog = Dialogs.Create(owner, T("new_task"), panel, Model.Text, delegate {
                AddTask(field.Text);
            });
            dialog.Loaded += delegate { field.Focus(); }; dialog.ShowDialog();
        }
        private void AddCalendar()
        {
            DockPanel header;
            var card = Card("calendar", Glass.Brush(241, 249, 245, 241), Glass.Ink, out header);
            var culture = CultureInfo.GetCultureInfo(Model.Text.Language);
            var today = DateTime.Today;
            var date = Glass.Label(today.ToString("D", culture), 17); date.FontWeight = FontWeights.SemiBold;
            card.Children.Add(date);
            var week = new System.Windows.Controls.Primitives.UniformGrid { Columns = 7, Margin = new Thickness(0, 7, 0, 0) };
            int offset = (7 + (int)today.DayOfWeek - (int)culture.DateTimeFormat.FirstDayOfWeek) % 7;
            for (int i = 0; i < 7; i++)
            {
                var day = today.AddDays(i - offset);
                var cell = new StackPanel();
                var weekday = Glass.Label(culture.DateTimeFormat.GetShortestDayName(day.DayOfWeek), 10);
                weekday.HorizontalAlignment = HorizontalAlignment.Center; cell.Children.Add(weekday);
                var number = Glass.Label(day.Day.ToString(), 13); number.HorizontalAlignment = HorizontalAlignment.Center;
                if (i == offset) { number.Foreground = Glass.Accent; number.FontWeight = FontWeights.Bold; }
                cell.Children.Add(number); week.Children.Add(cell);
            }
            card.Children.Add(week);
        }
    }
}
