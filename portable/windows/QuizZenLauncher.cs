using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace QuizZenPortable
{
    internal static class Program
    {
        internal const int Port = 57421;
        internal const string AppUrl = "http://127.0.0.1:57421/";
        private const string MutexName = "Local\\QuizZENAcademyPortableLauncher";

        [STAThread]
        private static void Main(string[] args)
        {
            bool createdNew;
            using (var mutex = new Mutex(true, MutexName, out createdNew))
            {
                if (!createdNew)
                {
                    OpenBrowser();
                    return;
                }

                var appDirectory = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
                if (!File.Exists(Path.Combine(appDirectory, "index.html")))
                {
                    MessageBox.Show(
                        "app フォルダーが見つかりません。ZIPをすべて展開してから起動してください。",
                        "Quiz ZEN Academy",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                try
                {
                    using (var server = new PortableServer(appDirectory, Port))
                    {
                        server.Start();
                        if (HasArgument(args, "--headless"))
                        {
                            new ManualResetEvent(false).WaitOne();
                            return;
                        }

                        Application.EnableVisualStyles();
                        Application.SetCompatibleTextRenderingDefault(false);
                        if (!HasArgument(args, "--no-browser")) OpenBrowser();
                        using (var context = new TrayApplicationContext(server))
                        {
                            Application.Run(context);
                        }
                    }
                }
                catch (SocketException error)
                {
                    LogError(error);
                    MessageBox.Show(
                        "起動用ポート 57421 を使用できません。ほかのアプリを終了してから、もう一度起動してください。",
                        "Quiz ZEN Academy",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                }
                catch (Exception error)
                {
                    LogError(error);
                    MessageBox.Show(
                        "起動できませんでした。\r\n\r\n" + error.Message,
                        "Quiz ZEN Academy",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                }
            }
        }

        private static void LogError(Exception error)
        {
            try
            {
                File.WriteAllText(
                    Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "launcher-error.log"),
                    DateTimeOffset.Now.ToString("O") + Environment.NewLine + error,
                    Encoding.UTF8
                );
            }
            catch (Exception) { }
        }

        private static bool HasArgument(string[] args, string expected)
        {
            foreach (var argument in args)
            {
                if (string.Equals(argument, expected, StringComparison.OrdinalIgnoreCase)) return true;
            }
            return false;
        }

        internal static void OpenBrowser()
        {
            try
            {
                Process.Start(new ProcessStartInfo(AppUrl) { UseShellExecute = true });
            }
            catch (Exception error)
            {
                MessageBox.Show(
                    "ブラウザを開けませんでした。次のURLを開いてください。\r\n" + AppUrl + "\r\n\r\n" + error.Message,
                    "Quiz ZEN Academy",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
            }
        }
    }

    internal sealed class TrayApplicationContext : ApplicationContext, IDisposable
    {
        private readonly PortableServer server;
        private readonly NotifyIcon trayIcon;
        private bool disposed;

        internal TrayApplicationContext(PortableServer server)
        {
            this.server = server;
            var menu = new ContextMenuStrip();
            menu.Items.Add("ブラウザで開く", null, delegate { Program.OpenBrowser(); });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("終了", null, delegate { ExitThread(); });

            trayIcon = new NotifyIcon
            {
                Icon = SystemIcons.Application,
                Text = "Quiz ZEN Academy",
                ContextMenuStrip = menu,
                Visible = true
            };
            trayIcon.DoubleClick += delegate { Program.OpenBrowser(); };
        }

        protected override void ExitThreadCore()
        {
            trayIcon.Visible = false;
            server.Dispose();
            base.ExitThreadCore();
        }

        public new void Dispose()
        {
            if (disposed) return;
            disposed = true;
            trayIcon.Visible = false;
            trayIcon.Dispose();
            base.Dispose();
        }
    }

    internal sealed class PortableServer : IDisposable
    {
        private readonly string rootDirectory;
        private readonly string rootPrefix;
        private readonly int port;
        private readonly Dictionary<string, string> securityHeaders;
        private TcpListener listener;
        private Thread listenerThread;
        private volatile bool running;

        internal PortableServer(string rootDirectory, int port)
        {
            this.rootDirectory = Path.GetFullPath(rootDirectory);
            rootPrefix = this.rootDirectory.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            this.port = port;
            securityHeaders = LoadSecurityHeaders(Path.Combine(this.rootDirectory, "_headers"));
        }

        internal void Start()
        {
            listener = new TcpListener(IPAddress.Loopback, port);
            listener.Start(32);
            running = true;
            listenerThread = new Thread(AcceptLoop) { IsBackground = true, Name = "QuizZenPortableServer" };
            listenerThread.Start();
        }

        private void AcceptLoop()
        {
            while (running)
            {
                try
                {
                    var client = listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(HandleClient, client);
                }
                catch (SocketException)
                {
                    if (running) Thread.Sleep(50);
                }
                catch (ObjectDisposedException)
                {
                    return;
                }
            }
        }

        private void HandleClient(object state)
        {
            using (var client = (TcpClient)state)
            {
                client.ReceiveTimeout = 5000;
                client.SendTimeout = 10000;
                using (var stream = client.GetStream())
                using (var reader = new StreamReader(stream, Encoding.ASCII, false, 4096, true))
                {
                    try
                    {
                        var requestLine = reader.ReadLine();
                        if (string.IsNullOrWhiteSpace(requestLine)) return;

                        var headerCharacters = requestLine.Length;
                        string headerLine;
                        while (!string.IsNullOrEmpty(headerLine = reader.ReadLine()))
                        {
                            headerCharacters += headerLine.Length;
                            if (headerCharacters > 16384)
                            {
                                WriteTextResponse(stream, 431, "Request Header Fields Too Large", "Request headers are too large.", false);
                                return;
                            }
                        }

                        var parts = requestLine.Split(' ');
                        if (parts.Length < 2)
                        {
                            WriteTextResponse(stream, 400, "Bad Request", "Bad request.", false);
                            return;
                        }

                        var method = parts[0].ToUpperInvariant();
                        var headOnly = method == "HEAD";
                        if (method != "GET" && !headOnly)
                        {
                            WriteTextResponse(stream, 405, "Method Not Allowed", "Only GET and HEAD are supported.", false);
                            return;
                        }

                        var requestPath = parts[1].Split('?', '#')[0];
                        requestPath = Uri.UnescapeDataString(requestPath).Replace('/', Path.DirectorySeparatorChar);
                        requestPath = requestPath.TrimStart(Path.DirectorySeparatorChar);
                        if (string.IsNullOrEmpty(requestPath)) requestPath = "index.html";

                        var filePath = Path.GetFullPath(Path.Combine(rootDirectory, requestPath));
                        if (!filePath.StartsWith(rootPrefix, StringComparison.OrdinalIgnoreCase))
                        {
                            WriteTextResponse(stream, 403, "Forbidden", "Forbidden.", headOnly);
                            return;
                        }
                        if (Directory.Exists(filePath)) filePath = Path.Combine(filePath, "index.html");
                        if (!File.Exists(filePath))
                        {
                            WriteTextResponse(stream, 404, "Not Found", "Not found.", headOnly);
                            return;
                        }

                        WriteFileResponse(stream, filePath, headOnly);
                    }
                    catch (Exception)
                    {
                        try { WriteTextResponse(stream, 500, "Internal Server Error", "Unable to serve this file.", false); }
                        catch (Exception) { }
                    }
                }
            }
        }

        private void WriteFileResponse(NetworkStream stream, string filePath, bool headOnly)
        {
            var info = new FileInfo(filePath);
            WriteResponseHeaders(stream, 200, "OK", MimeType(filePath), info.Length);
            if (headOnly) return;
            using (var file = File.OpenRead(filePath)) file.CopyTo(stream);
        }

        private void WriteTextResponse(NetworkStream stream, int status, string reason, string message, bool headOnly)
        {
            var body = Encoding.UTF8.GetBytes(message);
            WriteResponseHeaders(stream, status, reason, "text/plain; charset=utf-8", body.Length);
            if (!headOnly) stream.Write(body, 0, body.Length);
        }

        private void WriteResponseHeaders(NetworkStream stream, int status, string reason, string contentType, long contentLength)
        {
            var builder = new StringBuilder();
            builder.Append("HTTP/1.1 ").Append(status).Append(' ').Append(reason).Append("\r\n");
            builder.Append("Content-Type: ").Append(contentType).Append("\r\n");
            builder.Append("Content-Length: ").Append(contentLength).Append("\r\n");
            builder.Append("Cache-Control: no-cache\r\n");
            builder.Append("Connection: close\r\n");
            foreach (var header in securityHeaders)
            {
                builder.Append(header.Key).Append(": ").Append(header.Value).Append("\r\n");
            }
            builder.Append("\r\n");
            var bytes = Encoding.ASCII.GetBytes(builder.ToString());
            stream.Write(bytes, 0, bytes.Length);
        }

        private static Dictionary<string, string> LoadSecurityHeaders(string filePath)
        {
            var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (!File.Exists(filePath)) return headers;
            foreach (var sourceLine in File.ReadAllLines(filePath, Encoding.UTF8))
            {
                if (string.IsNullOrWhiteSpace(sourceLine) || !char.IsWhiteSpace(sourceLine[0])) continue;
                var line = sourceLine.Trim();
                var separator = line.IndexOf(':');
                if (separator <= 0) continue;
                var name = line.Substring(0, separator).Trim();
                var value = line.Substring(separator + 1).Trim();
                if (name.Length > 0 && value.Length > 0) headers[name] = value;
            }
            return headers;
        }

        private static string MimeType(string filePath)
        {
            switch (Path.GetExtension(filePath).ToLowerInvariant())
            {
                case ".html": return "text/html; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".js": case ".mjs": return "text/javascript; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
                case ".svg": return "image/svg+xml";
                case ".png": return "image/png";
                case ".jpg": case ".jpeg": return "image/jpeg";
                case ".webp": return "image/webp";
                case ".gif": return "image/gif";
                case ".avif": return "image/avif";
                case ".ico": return "image/x-icon";
                case ".woff": return "font/woff";
                case ".woff2": return "font/woff2";
                case ".ttf": return "font/ttf";
                case ".txt": case ".md": return "text/plain; charset=utf-8";
                default: return "application/octet-stream";
            }
        }

        public void Dispose()
        {
            running = false;
            if (listener != null) listener.Stop();
            if (listenerThread != null && listenerThread.IsAlive) listenerThread.Join(1000);
            listener = null;
            listenerThread = null;
        }
    }
}
