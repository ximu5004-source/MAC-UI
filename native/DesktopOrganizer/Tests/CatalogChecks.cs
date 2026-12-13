using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.AccessControl;
using System.Security.Principal;
using MacUI.Desktop.Native;

internal static class CatalogChecks
{
    private static void Check(bool condition, string message)
    {
        if (!condition) throw new Exception("Catalog check failed: " + message);
    }

    private static DesktopEntry ByFileName(IEnumerable<DesktopEntry> entries, string fileName)
    {
        return entries.Single(entry => String.Equals(
            Path.GetFileName(entry.Path), fileName, StringComparison.OrdinalIgnoreCase));
    }

    internal static void Run(string root)
    {
        if (String.IsNullOrEmpty(root) || !Directory.Exists(root))
            throw new DirectoryNotFoundException("Catalog checks require an existing root directory.");

        string testRoot = Path.Combine(Path.GetFullPath(root), "catalog-checks-" + Guid.NewGuid().ToString("N"));
        string scanFolder = Path.Combine(testRoot, "scan");
        string mappedFolder = Path.Combine(testRoot, "mapped");
        string mergeUserFolder = Path.Combine(testRoot, "merge-user");
        string mergeSharedFolder = Path.Combine(testRoot, "merge-shared");
        string hiddenFile = Path.Combine(scanFolder, "hidden.txt");
        string systemFile = Path.Combine(scanFolder, "system.txt");
        var originalAttributes = new Dictionary<string, FileAttributes>();

        try
        {
            Directory.CreateDirectory(scanFolder);
            Directory.CreateDirectory(mappedFolder);
            Directory.CreateDirectory(mergeUserFolder);
            Directory.CreateDirectory(mergeSharedFolder);

            string visibleFile = Path.Combine(scanFolder, "visible.txt");
            string linkFile = Path.Combine(scanFolder, "Editor.LNK");
            string urlFile = Path.Combine(scanFolder, "Website.Url");
            string sameStemLink = Path.Combine(scanFolder, "SharedName.lnk");
            string sameStemUrl = Path.Combine(scanFolder, "sharedname.url");
            string linkFolder = Path.Combine(scanFolder, "Folder.lnk");
            string urlFolder = Path.Combine(scanFolder, "WebFolder.url");
            File.WriteAllText(visibleFile, "visible");
            File.WriteAllText(hiddenFile, "hidden");
            File.WriteAllText(systemFile, "system");
            File.WriteAllText(linkFile, "shortcut");
            File.WriteAllText(urlFile, "shortcut");
            File.WriteAllText(sameStemLink, "shortcut");
            File.WriteAllText(sameStemUrl, "shortcut");
            Directory.CreateDirectory(linkFolder);
            Directory.CreateDirectory(urlFolder);

            originalAttributes[hiddenFile] = File.GetAttributes(hiddenFile);
            originalAttributes[systemFile] = File.GetAttributes(systemFile);
            File.SetAttributes(hiddenFile, originalAttributes[hiddenFile] | FileAttributes.Hidden);
            File.SetAttributes(systemFile, originalAttributes[systemFile] | FileAttributes.System);

            List<DesktopEntry> scanned = ShellCatalog.ReadFolder(scanFolder, false);
            Check(scanned.Any(entry => entry.Path == visibleFile), "ordinary files are enumerated");
            Check(!scanned.Any(entry => entry.Path == hiddenFile), "hidden files are filtered");
            Check(!scanned.Any(entry => entry.Path == systemFile), "system files are filtered");

            DesktopEntry link = ByFileName(scanned, "Editor.LNK");
            DesktopEntry url = ByFileName(scanned, "Website.Url");
            Check(link.Name == "Editor" && link.Extension == "lnk" && !link.IsDirectory, ".lnk shortcut display name and extension");
            Check(url.Name == "Website" && url.Extension == "url" && !url.IsDirectory, ".url shortcut display name and extension");
            Check(ByFileName(scanned, "SharedName.lnk").Name == "SharedName"
                && ByFileName(scanned, "sharedname.url").Name == "sharedname"
                && scanned.Count(entry => entry.Name.Equals("SharedName", StringComparison.OrdinalIgnoreCase)) == 2,
                "different shortcut extensions with the same display name are retained");

            DesktopEntry folderWithLinkSuffix = ByFileName(scanned, "Folder.lnk");
            DesktopEntry folderWithUrlSuffix = ByFileName(scanned, "WebFolder.url");
            Check(folderWithLinkSuffix.Name == "Folder.lnk" && folderWithLinkSuffix.Extension == "" && folderWithLinkSuffix.IsDirectory,
                "a directory ending in .lnk keeps its full name");
            Check(folderWithUrlSuffix.Name == "WebFolder.url" && folderWithUrlSuffix.Extension == "" && folderWithUrlSuffix.IsDirectory,
                "a directory ending in .url keeps its full name");

            string mappedFile = Path.Combine(mappedFolder, "available.txt");
            File.WriteAllText(mappedFile, "available");
            string missingFolder = Path.Combine(testRoot, "missing");
            using (var catalog = new ShellCatalog(testRoot))
            {
                CatalogSnapshot snapshot = catalog.Read(new[] { missingFolder, mappedFolder }).GetAwaiter().GetResult();
                Check(snapshot.Folders.ContainsKey(mappedFolder) && snapshot.Folders[mappedFolder].Any(entry => entry.Path == mappedFile),
                    "an available mapped folder is read");
                Check(snapshot.Errors.ContainsKey(missingFolder) && !snapshot.Folders.ContainsKey(missingFolder),
                    "a missing mapped folder reports an isolated error");
                var denied = Directory.GetAccessControl(mappedFolder);
                FileSystemAccessRule denyList;
                using (var identity = WindowsIdentity.GetCurrent())
                    denyList = new FileSystemAccessRule(identity.User, FileSystemRights.ListDirectory, AccessControlType.Deny);
                denied.AddAccessRule(denyList);
                try
                {
                    Directory.SetAccessControl(mappedFolder, denied);
                    snapshot = catalog.Read(new[] { mappedFolder, scanFolder }).GetAwaiter().GetResult();
                    Check(snapshot.Errors.ContainsKey(mappedFolder) && !snapshot.Folders.ContainsKey(mappedFolder), "access denied is isolated");
                    Check(snapshot.Desktop.Count > 0 && snapshot.Folders[scanFolder].Count == scanned.Count, "other roots stay readable");
                }
                finally
                {
                    var restored = Directory.GetAccessControl(mappedFolder);
                    restored.RemoveAccessRuleSpecific(denyList);
                    Directory.SetAccessControl(mappedFolder, restored);
                }
                snapshot = catalog.Read(new[] { mappedFolder }).GetAwaiter().GetResult();
                Check(!snapshot.Errors.ContainsKey(mappedFolder) && snapshot.Folders[mappedFolder].Count == 1, "restored read permission");
            }

            string userLauncher = Path.Combine(mergeUserFolder, "UserLauncher.lnk");
            string sharedLauncher = Path.Combine(mergeSharedFolder, "USERLAUNCHER.LNK");
            string userReport = Path.Combine(mergeUserFolder, "UserReport.lnk");
            string sharedReport = Path.Combine(mergeSharedFolder, "userreport.url");
            string sharedOnly = Path.Combine(mergeSharedFolder, "PublicOnly.txt");
            foreach (string path in new[] { userLauncher, sharedLauncher, userReport, sharedReport, sharedOnly })
                File.WriteAllText(path, "entry");

            var desktop = new List<DesktopEntry> {
                DesktopEntry.File(userLauncher, true),
                DesktopEntry.File(userReport, true)
            };
            List<DesktopEntry> shared = new[] { sharedLauncher, sharedReport, sharedOnly }
                .Select(path => DesktopEntry.File(path, true)).ToList();
            ShellCatalog.MergePublic(desktop, shared);

            Check(desktop.Count == 4, "shared entries merge without duplicate actual filenames");
            Check(desktop.Any(entry => entry.Path == userLauncher) && !desktop.Any(entry => entry.Path == sharedLauncher),
                "same actual filenames are deduplicated case-insensitively");
            Check(desktop.Any(entry => entry.Path == userReport) && desktop.Any(entry => entry.Path == sharedReport),
                "different actual filenames with the same shortcut display name are both retained");
            Check(desktop.Any(entry => entry.Path == sharedOnly), "a shared-only filename is added");
            Console.WriteLine("PASS: shortcut labels, hidden files, shared desktop merge, folder access denial and recovery");
        }
        finally
        {
            foreach (KeyValuePair<string, FileAttributes> item in originalAttributes)
                if (File.Exists(item.Key)) File.SetAttributes(item.Key, item.Value);
            if (Directory.Exists(testRoot)) Directory.Delete(testRoot, true);
        }
    }
}
