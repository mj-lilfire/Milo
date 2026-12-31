"""Starts the Summit 8000 web tool on this PC and opens it in the browser. Run by "Summit 8000 web tool.bat".

It uses the web server of the combined app (unreal/combined_app.py): this PC only, this folder only, and
nothing kept by the browser, so an old page cannot come back. Its ports are its own, so it never takes one
of the combined app's. Plans, teams and logs belong to the address they were saved at, so the first port is
always tried first.
"""
import os
import sys
import time
import webbrowser

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "unreal"))
import combined_app  # noqa: E402

PORTS = range(8020, 8040)      # the combined app has 8000 to 8019
RUN_PATH = "/run-0"            # the same address each time, so that a link or a bookmark still opens


def start(ports=PORTS):
    server, said = combined_app.start_server(ports)
    server.run_path = RUN_PATH
    url = combined_app.page_url(server)
    combined_app.check(url)
    return server, url, said


def main(ports=PORTS, show=webbrowser.open, wait=None):
    server, url, said = start(ports)
    try:
        for line in said:
            print(line)
        port = server.server_address[1]
        if port != ports[0]:
            print("If the web tool is already open in another black window, use that one and close this one.")
            print("Plans, teams and logs saved in the tool belong to port %d, so they are not shown here. They are not lost." % ports[0])
        print("Summit 8000 web tool: %s" % url)
        print("Keep this window open while you use it. Close it to stop.", flush=True)
        if not show(url):
            print("The browser did not open by itself. Copy the address above into it.", flush=True)
        while wait is None or wait():
            time.sleep(1)
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception as problem:
        print("The web tool could not start: %s" % problem)
        sys.exit(1)
