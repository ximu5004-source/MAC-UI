using System;
using System.IO;
using System.Diagnostics;
using System.Text;
using System.Threading;
using MacUI.Desktop.Native;

internal static class AtomicWriteTests
{
    private static int assertions;

    private sealed class ReadLease : IDisposable
    {
        private readonly ManualResetEvent ready = new ManualResetEvent(false);
        private readonly Thread thread;
        private Exception error;

        internal ReadLease(string path, int durationMilliseconds)
        {
            thread = new Thread(delegate() {
                try
                {
                    using (new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
                    {
                        ready.Set();
                        Thread.Sleep(durationMilliseconds);
                    }
                }
                catch (Exception exception)
                {
                    error = exception;
                    ready.Set();
                }
            });
            thread.IsBackground = true;
            thread.Start();
            if (!ready.WaitOne(5000)) throw new TimeoutException("Timed out waiting for the file lease.");
            if (error != null) throw new IOException("Could not acquire the test file lease.", error);
        }

        public void Dispose()
        {
            if (!thread.Join(5000)) throw new TimeoutException("Timed out waiting for the test file lease to close.");
            ready.Dispose();
            if (error != null) throw new IOException("Test file lease failed.", error);
        }
    }

    private static void Check(bool value, string message)
    {
        if (!value) throw new Exception("AtomicWrite test failed: " + message);
        assertions++;
    }

    private static string NewDirectory()
    {
        return Path.Combine(Path.GetTempPath(), "macui-atomic-write-tests-" + Guid.NewGuid().ToString("N"));
    }

    private static void TestInitialSave(string directory)
    {
        string path = Path.Combine(directory, "initial.json");
        string backup = Path.Combine(directory, "initial.backup.json");
        Json.AtomicWrite(path, "first-value", backup);
        Check(File.ReadAllText(path, Encoding.UTF8) == "first-value", "first save moves the new file into place");
        Check(!File.Exists(backup), "first save does not create a backup without a previous target");
        Check(Directory.GetFiles(directory, "initial.json.*.tmp").Length == 0, "first save leaves no temporary file");
    }

    private static void TestTransientLock(string directory)
    {
        string path = Path.Combine(directory, "transient.json");
        string backup = Path.Combine(directory, "transient.backup.json");
        File.WriteAllText(path, "old-content", new UTF8Encoding(false));
        using (var lease = new ReadLease(path, 150))
            Json.AtomicWrite(path, "new-content", backup);
        Check(File.ReadAllText(path, Encoding.UTF8) == "new-content", "replacement succeeds after a short-lived reader releases the target");
        Check(File.ReadAllText(backup, Encoding.UTF8) == "old-content", "successful replacement preserves the previous target in the backup");
        Check(Directory.GetFiles(directory, "transient.json.*.tmp").Length == 0, "successful retry leaves no temporary file");
    }

    private static void TestPersistentLock(string directory)
    {
        string path = Path.Combine(directory, "persistent.json");
        string backup = Path.Combine(directory, "persistent.backup.json");
        File.WriteAllText(path, "preserved-content", new UTF8Encoding(false));
        IOException failure = null;
        var stopwatch = Stopwatch.StartNew();
        using (var lease = new ReadLease(path, 1800))
        {
            try { Json.AtomicWrite(path, "rejected-content", backup); }
            catch (IOException error) { failure = error; }
            stopwatch.Stop();
            Check(failure != null, "replacement reports an IOException when the target remains locked");
            Check(stopwatch.ElapsedMilliseconds >= 1000, "persistent sharing violations exhaust the bounded retry delays before failure");
            Check(File.ReadAllText(path, Encoding.UTF8) == "preserved-content", "failed replacement preserves the original target");
            Check(!File.Exists(backup), "failed replacement does not create a backup");
            Check(Directory.GetFiles(directory, "persistent.json.*.tmp").Length == 0, "failed replacement removes its temporary file");
        }
    }

    internal static int Run()
    {
        assertions = 0;
        string directory = NewDirectory();
        Directory.CreateDirectory(directory);
        try
        {
            TestInitialSave(directory);
            TestTransientLock(directory);
            TestPersistentLock(directory);
            Console.WriteLine("PASS: AtomicWrite regression checks: " + assertions);
            return assertions;
        }
        finally { Directory.Delete(directory, true); }
    }
}
