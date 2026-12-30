"""python -m unittest summit8000/tests/test_web_tool.py   (from any folder)"""
import contextlib
import importlib.util
import io
import os
import socket
import unittest
import urllib.error
import urllib.request

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web_tool.py")
spec = importlib.util.spec_from_file_location("web_tool", PATH)
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)
OPEN = urllib.request.build_opener(urllib.request.ProxyHandler({})).open


def free_ports(count):
    held = [socket.create_server(("127.0.0.1", 0)) for _ in range(count)]
    ports = [s.getsockname()[1] for s in held]
    for s in held:
        s.close()
    return ports


class WebTool(unittest.TestCase):
    def run_tool(self, ports, look):
        seen, out = {}, io.StringIO()

        def show(url):
            seen["url"] = url
            seen["got"] = look(url)
            return True
        with contextlib.redirect_stdout(out):
            tool.main(ports, show, wait=lambda: False)
        return seen, out.getvalue()

    def test_ports_are_not_the_combined_apps(self):
        self.assertFalse(set(tool.PORTS) & set(tool.combined_app.PORTS))
        self.assertEqual(tool.PORTS[0], 8020)

    def test_opens_the_page_uncached_on_this_pc_and_stops(self):
        ports = free_ports(2)

        def look(url):
            with OPEN(url + "index.html") as page:
                self.assertEqual(page.headers["Cache-Control"], "no-store")
                return b"Summit 8000" in page.read()
        seen, out = self.run_tool(ports, look)
        self.assertTrue(seen["got"])
        self.assertEqual(seen["url"], "http://127.0.0.1:%d/run-0/summit8000/" % ports[0])
        self.assertIn("Keep this window open", out)
        with self.assertRaises(OSError):
            socket.create_connection(("127.0.0.1", ports[0]), timeout=1)

    def test_serves_this_folder_only(self):
        def look(url):
            for bad in (url + "../README.md", url.replace("/summit8000/", "/README.md"), url.replace("/run-0", ""), url + "app/"):
                with self.assertRaises(urllib.error.HTTPError):
                    OPEN(bad)
            return True
        self.assertTrue(self.run_tool(free_ports(1), look)[0]["got"])

    def test_a_port_in_use_is_left_alone_and_said(self):
        ports = free_ports(2)
        with socket.create_server(("127.0.0.1", ports[0])):
            seen, out = self.run_tool(ports, lambda url: True)
        self.assertIn(":%d/" % ports[1], seen["url"])
        self.assertIn("They are not lost", out)


if __name__ == "__main__":
    unittest.main()
