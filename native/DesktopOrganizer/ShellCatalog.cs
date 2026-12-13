using Microsoft.Win32;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace MacUI.Desktop.Native
{
    internal sealed class DesktopEntry
    {
        internal string Path, Name, Extension;
        internal bool IsDirectory, IsDesktop, IsNamespace;
        internal long Size, Modified;
        internal string Key { get { return Json.Key(Path); } }
        internal bool IsShortcut { get { return Extension == "lnk" || Extension == "url" || Extension == "appref-ms"; } }
        internal static DesktopEntry File(string path, bool desktop)
        {
            return FromInfo((System.IO.File.GetAttributes(path) & FileAttributes.Directory) != 0
                ? (FileSystemInfo)new DirectoryInfo(path) : new FileInfo(path), desktop);
        }
        internal static DesktopEntry FromInfo(FileSystemInfo info, bool desktop)
        {
            var file = info as FileInfo;
            var entry = new DesktopEntry { Path = info.FullName, Name = info.Name, Extension = file == null ? "" : info.Extension.TrimStart('.').ToLowerInvariant(),
                IsDirectory = file == null, IsDesktop = desktop, Size = file == null ? 0 : file.Length, Modified = (long)(info.LastWriteTimeUtc - new DateTime(1970, 1, 1)).TotalMilliseconds };
            if (entry.IsShortcut && info.Name.Length > info.Extension.Length) entry.Name = System.IO.Path.GetFileNameWithoutExtension(info.Name);
            return entry;
        }
    }

    internal sealed class CatalogSnapshot
    {
        internal readonly List<DesktopEntry> Desktop = new List<DesktopEntry>();
        internal readonly Dictionary<string, List<DesktopEntry>> Folders = new Dictionary<string, List<DesktopEntry>>(StringComparer.OrdinalIgnoreCase);
        internal readonly Dictionary<string, string> Errors = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        internal readonly List<Exception> Warnings = new List<Exception>();
    }

    internal sealed class ShellCatalog : IDisposable
    {
        private readonly StaWorker worker = new StaWorker("macui.desktop.catalog");
        private readonly StaWorker icons = new StaWorker("macui.desktop.icons");
        private readonly Dictionary<string, ImageSource> cache = new Dictionary<string, ImageSource>();
        internal readonly string DesktopPath, PublicPath;
        internal ShellCatalog(string testRoot)
        {
            DesktopPath = testRoot ?? Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            PublicPath = testRoot == null ? Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory) : null;
        }
        internal Task<CatalogSnapshot> Read(string[] folders)
        {
            return worker.Run(delegate {
                var snapshot = new CatalogSnapshot();
                snapshot.Desktop.AddRange(ReadFolder(DesktopPath, true, snapshot.Warnings));
                if (!String.IsNullOrEmpty(PublicPath) && !String.Equals(PublicPath, DesktopPath, StringComparison.OrdinalIgnoreCase))
                {
                    try { MergePublic(snapshot.Desktop, ReadFolder(PublicPath, true, snapshot.Warnings)); }
                    catch (Exception error) { if (!IsReadFailure(error)) throw; snapshot.Warnings.Add(error); }
                }
                if (PublicPath != null) snapshot.Desktop.AddRange(NamespaceItems(snapshot.Warnings));
                foreach (var folder in folders.Distinct(StringComparer.OrdinalIgnoreCase))
                {
                    try { snapshot.Folders[folder] = ReadFolder(folder, false, snapshot.Warnings); }
                    catch (Exception error) { if (!IsReadFailure(error)) throw; snapshot.Errors[folder] = error.Message; }
                }
                return snapshot;
            });
        }
        internal static bool IsReadFailure(Exception error)
        {
            return error is IOException || error is UnauthorizedAccessException || error is System.Security.SecurityException ||
                error is ExternalException || error is ArgumentException || error is NotSupportedException || error is InvalidCastException ||
                error is FormatException || error is OverflowException;
        }
        internal static void MergePublic(List<DesktopEntry> desktop, IEnumerable<DesktopEntry> shared)
        {
            var names = new HashSet<string>(desktop.Select(item => Path.GetFileName(item.Path)), StringComparer.OrdinalIgnoreCase);
            foreach (var item in shared) if (names.Add(Path.GetFileName(item.Path))) desktop.Add(item);
        }
        internal static List<DesktopEntry> ReadFolder(string folder, bool desktop, List<Exception> warnings = null)
        {
            var result = new List<DesktopEntry>();
            foreach (var info in new DirectoryInfo(folder).EnumerateFileSystemInfos())
            {
                try
                {
                    if ((info.Attributes & (FileAttributes.Hidden | FileAttributes.System)) == 0) result.Add(DesktopEntry.FromInfo(info, desktop));
                }
                catch (Exception error) { if (!IsReadFailure(error)) throw; if (warnings != null) warnings.Add(error); }
            }
            return result;
        }
        [DllImport("shell32")] private static extern int SHCreateItemWithParent(IntPtr parentId, IShellFolder parent, IntPtr childId, ref Guid iid, out IShellItem item);
        private static bool HiddenNamespace(string path)
        {
            int start = path.IndexOf('{'), end = path.IndexOf('}');
            if (start < 0 || end <= start) return false;
            string clsid = path.Substring(start, end - start + 1);
            const string root = @"Software\Microsoft\Windows\CurrentVersion\";
            foreach (RegistryKey hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
                using (var policy = hive.OpenSubKey(root + @"Policies\NonEnum"))
                    if (policy != null && Convert.ToInt32(policy.GetValue(clsid, 0)) != 0) return true;
            foreach (RegistryKey hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
                using (var hidden = hive.OpenSubKey(root + @"Explorer\HideDesktopIcons\NewStartPanel"))
                {
                    object value = hidden == null ? null : hidden.GetValue(clsid);
                    if (value != null) return Convert.ToInt32(value) != 0;
                }
            return false;
        }
        private static List<DesktopEntry> NamespaceItems(List<Exception> warnings)
        {
            var result = new List<DesktopEntry>(); IShellFolder folder = null; IEnumIDList list = null;
            try
            {
                Win32.Check(Win32.SHGetDesktopFolder(out folder));
                folder.EnumObjects(IntPtr.Zero, 0x20 | 0x40, out list);
                if (list == null) return result;
                var keys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                IntPtr pidl; uint fetched;
                while (list.Next(1, out pidl, out fetched) == 0 && fetched == 1)
                {
                    IShellItem item = null;
                    try
                    {
                        Guid iid = typeof(IShellItem).GUID;
                        Win32.Check(SHCreateItemWithParent(IntPtr.Zero, folder, pidl, ref iid, out item));
                        uint attrs; item.GetAttributes(0x40000000 | 0x80000 | 0x100000, out attrs);
                        if ((attrs & (0x40000000 | 0x80000 | 0x100000)) != 0) continue;
                        string path = Win32.DisplayName(item, 0x80028000);
                        if (!String.IsNullOrEmpty(path) && !HiddenNamespace(path) && keys.Add(Json.Key(path)))
                            result.Add(new DesktopEntry { Path = path, Name = Win32.DisplayName(item, 0), Extension = "", IsNamespace = true, IsDesktop = true });
                    }
                    catch (Exception error) { if (!IsReadFailure(error)) throw; warnings.Add(error); }
                    finally { Win32.Release(item); Marshal.FreeCoTaskMem(pidl); }
                }
                return result;
            }
            catch (Exception error) { if (!IsReadFailure(error)) throw; warnings.Add(error); return result; }
            finally { Win32.Release(list); Win32.Release(folder); }
        }
        internal Task<ImageSource> Icon(DesktopEntry entry, int size)
        {
            string key = entry.Key + "|" + entry.Modified + "|" + size;
            return icons.Run<ImageSource>(delegate {
                ImageSource image;
                if (cache.TryGetValue(key, out image)) return image;
                IShellItem item = null; IntPtr bitmap = IntPtr.Zero;
                try
                {
                    item = Win32.Item(entry.Path);
                    ((IShellItemImageFactory)item).GetImage(new Win32.SIZE { X = size, Y = size }, 0x4 | 0x1 | 0x100, out bitmap);
                    if (bitmap == IntPtr.Zero) throw new InvalidDataException(entry.Path);
                    image = Imaging.CreateBitmapSourceFromHBitmap(bitmap, IntPtr.Zero, Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions());
                    image.Freeze();
                    if (cache.Count >= 1024) cache.Clear();
                    cache[key] = image;
                    return image;
                }
                finally { if (bitmap != IntPtr.Zero) Win32.DeleteObject(bitmap); Win32.Release(item); }
            });
        }
        public void Dispose() { worker.Dispose(); icons.Dispose(); }
    }
}
