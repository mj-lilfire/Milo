"""python -m unittest summit8000/unreal/Tests/embed/test_combined_app.py   (from any folder)

Runs combined_app.py with a stand-in for the Unreal viewer. What only Windows does, several programs
on one port, cannot be shown on another system; there the port is first asked whether it answers.
"""
import contextlib
import functools
import http.server
import importlib.util
import io
import os
import socket
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "combined_app.py")
spec = importlib.util.spec_from_file_location("combined_app", APP)
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
OPEN = urllib.request.build_opener(urllib.request.ProxyHandler({})).open


def free_ports(count):
    held = [socket.create_server(("127.0.0.1", 0)) for _ in range(count)]
    ports = [s.getsockname()[1] for s in held]
    for s in held:
        s.close()
    return ports


@contextlib.contextmanager
def plain_server(folder, port):
    quiet = type("Quiet", (http.server.SimpleHTTPRequestHandler,), {"log_message": lambda *a: None})
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(quiet, directory=folder)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        yield server
        server.shutdown()


class CombinedApp(unittest.TestCase):
    def status(self, url, **headers):
        try:
            with OPEN(urllib.request.Request(url, headers=headers), timeout=5) as page:
                return page.status, page.headers, page.read()
        except urllib.error.HTTPError as err:
            return err.code, err.headers, b""

    def test_serves_this_folder_uncached_and_nothing_else(self):
        server, said = app.start_server(free_ports(1))
        try:
            url = app.page_url(server)
            app.check(url)
            self.assertEqual(said, [])
            for name, kind in (("index.html", "text/html"), ("app/main.js", "text/javascript"), ("app/style.css", "text/css"), ("data/peaks.json", "application/json")):
                code, headers, body = self.status(url + name, **{"If-Modified-Since": "Fri, 01 Jan 2100 00:00:00 GMT"})
                self.assertEqual((code, headers["Cache-Control"]), (200, "no-store"), name)
                self.assertTrue(headers["Content-Type"].startswith(kind), headers["Content-Type"])
                with open(os.path.join(app.REPO, "summit8000", name), "rb") as own:
                    self.assertEqual(body, own.read())
            root = url[:url.index("/run-")]
            for bad in (root + "/summit8000/index.html", root + "/run-0123456789ab/summit8000/index.html",
                        root + server.run_path + "/README.md", root + server.run_path + "/.git/config",
                        root + server.run_path + "/summit8000/../.git/config", root + server.run_path + "/summit8000/%2e%2e/README.md", url + "app/"):
                self.assertEqual(self.status(bad)[0], 404, bad)
        finally:
            server.shutdown()
            server.server_close()

    def test_two_starts_never_share_an_address(self):
        ports = free_ports(2)
        first, _ = app.start_server(ports)
        second, said = app.start_server(ports)
        try:
            self.assertEqual([first.server_address[1], second.server_address[1]], ports)
            self.assertEqual(said, ["Port %d is in use by another program. It is left alone." % ports[0]])
            self.assertNotEqual(first.run_path, second.run_path)
        finally:
            for server in (first, second):
                server.shutdown()
                server.server_close()

    def test_the_same_port_again_straight_after_closing(self):
        ports = free_ports(2)
        for _ in range(3):
            server, said = app.start_server(ports)
            app.check(app.page_url(server))
            server.shutdown()
            server.server_close()
            self.assertEqual((server.server_address[1], said), (ports[0], []))

    def test_whole_start_beside_an_old_server(self):
        ports = free_ports(2)
        with tempfile.TemporaryDirectory() as old, tempfile.TemporaryDirectory() as work:
            os.mkdir(os.path.join(old, "summit8000"))
            with open(os.path.join(old, "summit8000", "index.html"), "w") as f:
                f.write("<title>Summit 8000</title> an old copy")
            # The stand-in viewer writes down what it was started with and what it was served.
            viewer = os.path.join(work, "viewer.py")
            seen = os.path.join(work, "seen.txt")
            with open(viewer, "w") as f:
                f.write("import sys,urllib.request as u\nurl=[a for a in sys.argv if a.startswith('-S8KWebUrl=')][0].split('=',1)[1]\n"
                        "o=u.build_opener(u.ProxyHandler({}))\nopen(%r,'wb').write(' '.join(sys.argv[1:]).encode()+b'\\n'+o.open(url+'index.html').read())\n" % seen)
            command, before = app.viewer_command, app.PORTS
            app.viewer_command = lambda *given: [sys.executable, viewer] + command(*given)[1:]
            app.PORTS = ports
            try:
                with plain_server(old, ports[0]):
                    out = io.StringIO()
                    with contextlib.redirect_stdout(out):
                        app.main(["K2", "overlay", "selftest"])
                    self.assertIn("Port %d is in use by another web server with a Summit 8000 page. It is left alone." % ports[0], out.getvalue())
                    self.assertIn("They are not lost.", out.getvalue())
                    # The old server still runs; ours has gone with the viewer.
                    self.assertIn(b"old copy", self.status("http://127.0.0.1:%d/summit8000/index.html" % ports[0])[2])
                    self.assertIsNone(app.who_answers(ports[1]))
            finally:
                app.viewer_command, app.PORTS = command, before
            with open(seen, "rb") as f:
                line, page = f.read().split(b"\n", 1)
            for part in (b" K2 ", b"-S8KEmbed ", b"-S8KPanels=overlay", b"-S8KEmbedSelfTest", b"-S8KOtherPort"):
                self.assertIn(part, line)
            self.assertNotIn(b"old copy", page)

    def test_a_second_double_click_starts_nothing(self):
        started = []
        with tempfile.TemporaryDirectory() as work:
            before = app.run, app.take_turn, app.SECOND_START_S
            lock = functools.partial(before[1], os.path.join(work, "a", "lock"))
            app.take_turn, app.SECOND_START_S = lock, 0

            def run(args):
                started.append(list(args))
                if len(started) == 1:
                    out = io.StringIO()
                    with contextlib.redirect_stdout(out):
                        self.assertEqual(app.main([]), 0)          # while the first is open
                    self.assertIn("already open", out.getvalue())
                    app.main(["K2", "overlay", "selftest"])        # a named start may run beside it
                if len(started) == 4:
                    raise RuntimeError("it could not start")
            app.run = run
            try:
                app.main([])
                self.assertEqual(started, [[], ["K2", "overlay", "selftest"]])
                app.main([])                                       # the first has closed
                with self.assertRaises(RuntimeError):
                    app.main([])
                app.main([])                                       # and after one that failed
                self.assertEqual(len(started), 5)
            finally:
                app.run, app.take_turn, app.SECOND_START_S = before

    def test_the_two_files_to_double_click(self):
        here = os.path.dirname(APP)
        with open(os.path.join(here, "Combined.bat"), "rb") as f:
            combined = f.read()
        with open(os.path.join(here, "Summit 8000.bat"), "rb") as f:
            simple = f.read()
        self.assertIn(b'call "%~dp0Combined.bat"\r\n', simple)
        for text in (combined, simple):
            self.assertEqual(text.count(b"\n"), text.count(b"\r\n"))
        self.assertIn(b"where python", combined)
        self.assertIn(b'combined_app.py" %*\r\nif errorlevel 1 pause', combined)

    def test_viewer_arguments(self):
        self.assertIn("-S8KPanels=overlay", app.viewer_command([], "u"))
        self.assertIn("Everest", app.viewer_command([], "u"))
        self.assertIn("-S8KGlassTest", app.viewer_command(["Everest", "glasstest"], "u"))
        self.assertNotIn("-S8KEmbedSelfTest", app.viewer_command(["K2", "overlay"], "u"))
        self.assertNotIn("-S8KOtherPort", app.viewer_command([], "u"))

    def test_a_named_mountain_opens_live_and_none_opens_the_globe(self):
        def start(*args):
            command = app.viewer_command(args, "u")
            panels = [a.split("=")[1] for a in command if a.startswith("-S8KPanels=")][0]
            return command[2], panels, "-S8KStartLive" in command, "-S8KEmbedSelfTest" in command
        self.assertEqual(start(), ("Everest", "overlay", False, False))        # a double-click
        self.assertEqual(start("overlay"), ("Everest", "overlay", False, False))
        self.assertEqual(start("K2"), ("K2", "overlay", True, False))
        self.assertEqual(start("K2", "right+top+left"), ("K2", "right+top+left", True, False))
        self.assertEqual(start("right+top"), ("Everest", "right+top", False, False))
        self.assertEqual(start("K2", "selftest"), ("K2", "overlay", True, True))
        self.assertEqual(start("K2", "overlay"), ("K2", "overlay", True, False))
        self.assertEqual(start("Everest", "overlay", "selftest"), ("Everest", "overlay", True, True))
        self.assertEqual(start("overlay", "selftest"), ("Everest", "overlay", False, True))
        self.assertEqual(start("NangaParbat", "right+top+bottom"), ("NangaParbat", "right+top+bottom", True, False))


if __name__ == "__main__":
    unittest.main()
