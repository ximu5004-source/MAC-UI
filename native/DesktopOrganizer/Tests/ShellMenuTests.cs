using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Interop;
using MacUI.Desktop.Native;

internal class TestContextMenuServer : IContextMenu
{
    internal int Result;
    internal int QueryCount;
    internal uint LastIndex, LastFirst, LastLast, LastFlags;
    internal Action<IntPtr> Fill;

    public int QueryContextMenu(IntPtr menu, uint index, uint first, uint last, uint flags)
    {
        QueryCount++;
        LastIndex = index; LastFirst = first; LastLast = last; LastFlags = flags;
        if (Fill != null) Fill(menu);
        return Result;
    }
    public void InvokeCommand(ref ShellMenu.INVOKE info) { throw new InvalidOperationException("Fake menu commands must never be invoked."); }
    public int GetCommandString(UIntPtr id, uint flags, IntPtr reserved, byte[] text, uint size) { return unchecked((int)0x80004001); }
}

internal sealed class TestContextMenu2Server : TestContextMenuServer, IContextMenu2
{
    public void GetCommandString(UIntPtr id, uint flags, IntPtr reserved, IntPtr text, uint size) { }
    public int HandleMenuMsg(uint message, IntPtr wparam, IntPtr lparam) { return 0; }
}

internal sealed class MenuSnapshot
{
    internal readonly List<string> Entries = new List<string>();
    internal int RootCount;
}

internal static class ShellMenuTests
{
    private const int InvalidArgument = unchecked((int)0x80070057);
    private const int Failure = unchecked((int)0x80004005);
    private static int assertions;

    [DllImport("user32")] private static extern IntPtr CreatePopupMenu();
    [DllImport("user32")] private static extern bool DestroyMenu(IntPtr menu);
    [DllImport("user32")] private static extern int GetMenuItemCount(IntPtr menu);
    [DllImport("user32", CharSet = CharSet.Unicode)] private static extern int GetMenuString(IntPtr menu, uint item, StringBuilder text, int count, uint flags);
    [DllImport("user32")] private static extern int GetMenuItemID(IntPtr menu, int position);
    [DllImport("user32")] private static extern IntPtr GetSubMenu(IntPtr menu, int position);
    [DllImport("user32", CharSet = CharSet.Unicode, SetLastError = true)] private static extern bool AppendMenu(IntPtr menu, uint flags, UIntPtr id, string text);

    private static void Check(bool value, string message)
    {
        if (!value) throw new Exception("ShellMenu test failed: " + message);
        assertions++;
    }

    private static void ExpectHresult(Action action, uint expected, string message)
    {
        Exception caught = null;
        try { action(); }
        catch (Exception error) { caught = error; }
        Check(caught != null && unchecked((uint)caught.HResult) == expected,
            message + (caught == null ? ": no exception" : ": 0x" + unchecked((uint)caught.HResult).ToString("X8")));
    }

    private static void AppendNativeLikeTree(IntPtr root, string shape)
    {
        int[] sizes = new[] { 4, 4, 2 };
        string[] labels = new[] { "View", "Sort", "New" };
        int ordinal = 0;
        for (int group = 0; group < sizes.Length; group++)
        {
            IntPtr submenu = CreatePopupMenu();
            if (submenu == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
            if (!AppendMenu(root, 0x10, new UIntPtr((ulong)submenu.ToInt64()), labels[group]))
            {
                DestroyMenu(submenu);
                throw new Win32Exception(Marshal.GetLastWin32Error());
            }
            for (int item = 0; item < sizes[group]; item++)
            {
                uint id = (uint)(100 + ordinal);
                if (shape == "zero-id" && ordinal == 0) id = 0;
                if (shape == "out-of-range" && ordinal == 0) id = 0x8000;
                if (shape == "duplicate-id" && ordinal == 4) id = 100;
                string text = labels[group] + " command " + item;
                if (!AppendMenu(submenu, 0, new UIntPtr(id), text)) throw new Win32Exception(Marshal.GetLastWin32Error());
                ordinal++;
            }
        }
    }

    private static void WithMenu(Action<IntPtr> action)
    {
        IntPtr menu = CreatePopupMenu();
        if (menu == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        try { action(menu); }
        finally { DestroyMenu(menu); }
    }

    private static void TestFakePolicy()
    {
        WithMenu(delegate(IntPtr menu) {
            AppendNativeLikeTree(menu, "valid");
            Check(ShellMenu.HasUsableDesktopMenu(menu), "native-like menu with populated submenus and valid command IDs is usable");
        });
        WithMenu(delegate(IntPtr menu) {
            Check(!ShellMenu.HasUsableDesktopMenu(menu), "empty menu is rejected");
        });
        Check(!ShellMenu.HasUsableDesktopMenu(new IntPtr(1)), "invalid HMENU is rejected as malformed");
        foreach (string shape in new[] { "zero-id", "out-of-range", "duplicate-id" })
        {
            WithMenu(delegate(IntPtr menu) {
                AppendNativeLikeTree(menu, shape);
                Check(!ShellMenu.HasUsableDesktopMenu(menu), shape + " menu is rejected");
            });
        }

        var accepted = new TestContextMenu2Server { Result = InvalidArgument, Fill = menu => AppendNativeLikeTree(menu, "valid") };
        IContextMenu acceptedContext = accepted;
        WithMenu(delegate(IntPtr menu) {
            ShellMenu.Populate(acceptedContext, menu, true, false);
            Check(ShellMenu.HasUsableDesktopMenu(menu), "E_INVALIDARG desktop menu is retained when IContextMenu2 and native structure are valid");
        });
        Check(accepted.QueryCount == 1 && accepted.LastIndex == 0 && accepted.LastFirst == 1 && accepted.LastLast == 0x7FFF && accepted.LastFlags == 0,
            "desktop fallback forwards the normal background query arguments");

        var malformedServer = new TestContextMenu2Server { Result = InvalidArgument };
        IContextMenu malformedContext = malformedServer;
        ExpectHresult(delegate { ShellMenu.Populate(malformedContext, new IntPtr(1), true, false); }, unchecked((uint)InvalidArgument), "fallback rejects malformed HMENU");
        TestRejectedFallback("empty", delegate(IntPtr menu) { }, true, true, InvalidArgument, InvalidArgument);
        TestRejectedFallback("zero command ID", menu => AppendNativeLikeTree(menu, "zero-id"), true, true, InvalidArgument, InvalidArgument);
        TestRejectedFallback("out-of-range command ID", menu => AppendNativeLikeTree(menu, "out-of-range"), true, true, InvalidArgument, InvalidArgument);
        TestRejectedFallback("duplicate command ID", menu => AppendNativeLikeTree(menu, "duplicate-id"), true, true, InvalidArgument, InvalidArgument);
        TestRejectedFallback("non-background file menu", menu => AppendNativeLikeTree(menu, "valid"), true, false, InvalidArgument, InvalidArgument);
        TestRejectedFallback("IContextMenu without IContextMenu2", menu => AppendNativeLikeTree(menu, "valid"), false, true, InvalidArgument, InvalidArgument);
        TestRejectedFallback("other failing HRESULT", menu => AppendNativeLikeTree(menu, "valid"), true, true, Failure, Failure);

        TestSuccessfulFlags(true, false, 0);
        TestSuccessfulFlags(true, true, 0x100);
        TestSuccessfulFlags(false, false, 0x90);
        TestSuccessfulFlags(false, true, 0x190);
    }

    private static void TestRejectedFallback(string label, Action<IntPtr> fill, bool hasContextMenu2, bool background, int queryResult, int expected)
    {
        IContextMenu context = hasContextMenu2
            ? (IContextMenu)new TestContextMenu2Server { Result = queryResult, Fill = fill }
            : new TestContextMenuServer { Result = queryResult, Fill = fill };
        WithMenu(delegate(IntPtr menu) {
            ExpectHresult(delegate { ShellMenu.Populate(context, menu, background, false); }, unchecked((uint)expected),
                "fallback rejects " + label);
        });
    }

    private static void TestSuccessfulFlags(bool background, bool extended, uint expectedFlags)
    {
        var server = new TestContextMenu2Server { Result = 0 };
        IContextMenu context = server;
        WithMenu(delegate(IntPtr menu) { ShellMenu.Populate(context, menu, background, extended); });
        Check(server.QueryCount == 1 && server.LastFlags == expectedFlags,
            "successful Populate forwards flags 0x" + expectedFlags.ToString("X"));
    }

    private static MenuSnapshot Capture(IntPtr menu, string prefix, int depth)
    {
        if (depth > 16) throw new Exception("Menu tree exceeds the supported test depth.");
        var result = new MenuSnapshot();
        int count = GetMenuItemCount(menu);
        if (count < 0) throw new Win32Exception(Marshal.GetLastWin32Error());
        if (depth == 0) result.RootCount = count;
        for (int position = 0; position < count; position++)
        {
            var label = new StringBuilder(512);
            GetMenuString(menu, (uint)position, label, label.Capacity, 0x400);
            string text = label.ToString();
            IntPtr submenu = GetSubMenu(menu, position);
            int id = GetMenuItemID(menu, position);
            string path = prefix.Length == 0 ? text : prefix + " > " + text;
            result.Entries.Add((submenu != IntPtr.Zero ? "P" : "I") + "|" + position + "|" + id + "|" + path);
            if (submenu != IntPtr.Zero)
            {
                MenuSnapshot child = Capture(submenu, path, depth + 1);
                result.Entries.AddRange(child.Entries);
            }
        }
        return result;
    }

    private static void CompareLiveMenus()
    {
        System.Windows.Forms.Application.OleRequired();
        foreach (bool extended in new[] { false, true })
        {
            uint flags = extended ? 0x100u : 0u;
            for (int repetition = 0; repetition < 2; repetition++)
            {
                using (var owner = new HwndSource(new HwndSourceParameters("macui.desktop.shell-menu-tests") { Width = 1, Height = 1 }))
                using (var nativeSelection = ShellSelection.Background(owner.Handle))
                using (var populatedSelection = ShellSelection.Background(owner.Handle))
                {
                    IntPtr nativeMenu = CreatePopupMenu(), populatedMenu = CreatePopupMenu();
                    if (nativeMenu == IntPtr.Zero || populatedMenu == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
                    try
                    {
                        int nativeResult = nativeSelection.Menu.QueryContextMenu(nativeMenu, 0, 1, 0x7FFF, flags);
                        Check(nativeResult >= 0 || nativeResult == InvalidArgument,
                            "live native QueryContextMenu returns success or the known desktop E_INVALIDARG");
                        ShellMenu.Populate(populatedSelection.Menu, populatedMenu, true, extended);
                        MenuSnapshot native = Capture(nativeMenu, "", 0);
                        MenuSnapshot populated = Capture(populatedMenu, "", 0);
                        Check(native.RootCount > 0 && native.RootCount == populated.RootCount,
                            (extended ? "extended" : "normal") + " menu root item count matches native Explorer");
                        Check(String.Join("\n", native.Entries.ToArray()) == String.Join("\n", populated.Entries.ToArray()),
                            (extended ? "extended" : "normal") + " recursive menu items and command IDs match native Explorer");
                        Console.WriteLine("LIVE_MENU_COMPARE extended={0} root={1} recursive_entries={2} query_hresult=0x{3:X8} repetition={4}",
                            extended, populated.RootCount, populated.Entries.Count, unchecked((uint)nativeResult), repetition + 1);
                    }
                    finally
                    {
                        DestroyMenu(nativeMenu);
                        DestroyMenu(populatedMenu);
                    }
                }
            }
        }
    }

    internal static int Run()
    {
        assertions = 0;
        TestFakePolicy();
        CompareLiveMenus();
        Console.WriteLine("PASS: ShellMenu regression checks: " + assertions);
        return assertions;
    }
}
