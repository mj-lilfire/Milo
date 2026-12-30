"""Starts the combined app: one web server for the panels, then the Unreal viewer. Run by Combined.bat.

The server lives inside this program and stops with it, so no servers pile up. It never joins a
server that is already running. On Windows several programs can hold one port at once, and then any
of them may answer; an old one may serve another folder, and Python's plain server lets the browser
keep old copies of a page. An old page could show old hazard screens. So: a port nobody else has,
this folder only, nothing cached, and a new address each time.
"""
import http.server
import os
import re
import secrets
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

try:
    import msvcrt
except ImportError:
    msvcrt = None
    import fcntl

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
HOST = "127.0.0.1"             # this PC only
PORTS = range(8000, 8020)
SECOND_START_S = 6              # long enough to read why a second double-click does nothing
# This PC's Unreal 5.9 install; set S8K_EDITOR if the engine moves.
EDITOR = r"C:\Users\matth\Epic Games\UE_5.9\Engine\Binaries\Win64\UnrealEditor.exe"
RUN_PATH = re.compile(r"^/run-[0-9a-f]+(?=/)")


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows takes these from the registry, where .js is sometimes text/plain; modules then fail.
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
                      ".css": "text/css", ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=REPO, **kwargs)

    def send_head(self):
        # Every start has its own /run-.../ in the address, so nothing kept from before can match.
        run = RUN_PATH.match(self.path)
        if not run or run.group(0) != self.server.run_path:
            self.send_error(404, "not an address of this run")
            return None
        self.path = self.path[run.end():]
        clean = self.translate_path(self.path)
        inside = os.path.join(REPO, "summit8000")
        if clean != inside and not clean.startswith(inside + os.sep):
            self.send_error(404, "outside summit8000")
            return None
        if "If-Modified-Since" in self.headers:
            del self.headers["If-Modified-Since"]    # always the file itself, never "not changed"
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404, "no such page")

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    # On Windows, reuse is what lets a second server take a port in use, so never there. Elsewhere it
    # only means not waiting for the last run's closed connections, and a port in use stays refused.
    allow_reuse_address = os.name != "nt"
    daemon_threads = True

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def who_answers(port):
    """None when nobody does, otherwise a few words for the user."""
    try:
        with socket.create_connection((HOST, port), timeout=1):
            pass
    except OSError:
        return None
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open("http://%s:%d/summit8000/index.html" % (HOST, port), timeout=2) as page:
            if b"summit 8000" in page.read(20000).lower():
                return "another web server with a Summit 8000 page"
    except (OSError, ValueError):
        pass
    return "another program"


def bind(port, tries):
    for left in range(tries, 0, -1):
        try:
            return Server((HOST, port), Handler)
        except OSError:
            if left == 1:
                raise
            time.sleep(0.5)


def start_server(ports=PORTS):
    """A running server on the first port that is really free, and what was said about the others."""
    said = []
    for port in ports:
        other = who_answers(port)
        if other is None:
            try:
                # The first port is worth a short wait: saved plans belong to it, and the last run
                # may only just have closed.
                server = bind(port, tries=8 if port == ports[0] else 1)
            except OSError:
                other = "another program, or is still being let go by the last run"
            else:
                server.run_path = "/run-" + secrets.token_hex(6)
                threading.Thread(target=server.serve_forever, daemon=True).start()
                return server, said
        said.append("Port %d is in use by %s. It is left alone." % (port, other))
    raise RuntimeError("no free port between %d and %d" % (ports[0], ports[-1]))


def page_url(server):
    return "http://%s:%d%s/summit8000/" % (HOST, server.server_address[1], server.run_path)


def check(url):
    """The page as this server gives it must be the file in this folder."""
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(url + "index.html", timeout=5) as page, open(os.path.join(REPO, "summit8000", "index.html"), "rb") as own:
        if page.read() != own.read():
            raise RuntimeError("the web server does not give this folder's page")


def take_turn(path=None):
    """The one place for an app started by double-click, or None when one is open already.

    Unreal shows no window for a while, so a second double-click is easily made. The file is locked,
    not merely there: the lock goes with this program however it ends, so nothing is ever left over.
    """
    path = path or os.path.join(HERE, "Saved", "S8K", "combined_app.lock")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    held = open(path, "a+")
    try:
        if msvcrt:
            held.seek(0)
            msvcrt.locking(held.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        held.close()
        return None
    return held


def is_layout(word):
    return word in ("overlay", "glasstest") or set(word.split("+")) <= {"left", "right", "top", "bottom"}


def viewer_command(args, url, other_port=False):
    args = list(args)
    # A layout may come first, with no mountain: "Combined.bat overlay".
    named = bool(args) and not is_layout(args[0])
    level = args.pop(0) if named else "Everest"
    panels = args.pop(0) if args and is_layout(args[0]) else "overlay"     # floating glass over the mountain
    command = [os.environ.get("S8K_EDITOR", EDITOR), os.path.join(HERE, "Summit8000.uproject"), level,
               "-game", "-windowed", "-ResX=1920", "-ResY=1080", "-ExecCmds=DisableAllScreenMessages",
               "-S8KEmbed", "-S8KPanels=" + panels, "-S8KWebUrl=" + url, "-log"]
    if other_port:
        command.append("-S8KOtherPort")      # the app then says that saved plans are not shown
    if panels == "glasstest":
        command.append("-S8KGlassTest")
    if named:
        command.append("-S8KStartLive")      # the page opens on this mountain, otherwise on the globe
    if "selftest" in args:
        command.append("-S8KEmbedSelfTest")
    return command


def main(args):
    # Started with words, as the tests do, an app may run beside another.
    turn = None if args else take_turn()
    if not args and turn is None:
        print("Summit 8000 is already open, or still starting. This second start closes by itself.", flush=True)
        time.sleep(SECOND_START_S)
        return 0
    try:
        return run(args)
    finally:
        if turn:
            turn.close()


def run(args):
    server, said = start_server(PORTS)
    try:
        url = page_url(server)
        check(url)
        for line in said:
            print(line)
        port = server.server_address[1]
        print("Web panels: port %d, from %s" % (port, os.path.join(REPO, "summit8000")))
        if port != PORTS[0]:
            print("Plans and settings saved in the app belong to the port they were saved on,")
            print("so ones saved on port %d are not shown this time. They are not lost." % PORTS[0])
        print("Keep this window open. It closes by itself when you close the app.", flush=True)
        return subprocess.call(viewer_command(args, url, port != PORTS[0]))
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except KeyboardInterrupt:
        pass
    except Exception as problem:
        print("The combined app could not start: %s" % problem)
        sys.exit(1)
