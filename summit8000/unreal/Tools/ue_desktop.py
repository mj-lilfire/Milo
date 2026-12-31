"""Run a program on its own hidden Windows desktop, wait for it, and give back its exit code: ue_desktop.py <program> [arguments]
Why: all windows of all open programs share one small store ("desktop heap"). On 31 December 2026 it was full, and Unreal then dies in its first ten
seconds ("Derived Data Cache was requested, but not available"). A desktop of its own has a store of its own. Only for off-screen work: nothing shows.
If this script is stopped, the program is stopped with it."""
import ctypes, ctypes.wintypes as w, subprocess, sys
k = ctypes.WinDLL("kernel32", use_last_error=True); u = ctypes.WinDLL("user32", use_last_error=True); P = ctypes.c_void_p


class SI(ctypes.Structure): _fields_ = [("cb", w.DWORD), ("r", w.LPWSTR), ("desktop", w.LPWSTR), ("title", w.LPWSTR)] + [(n, w.DWORD) for n in "x y xs ys xc yc fill flags".split()] + [("show", w.WORD), ("cb2", w.WORD), ("r2", P), ("i", P), ("o", P), ("e", P)]
class PI(ctypes.Structure): _fields_ = [("p", w.HANDLE), ("t", w.HANDLE), ("pid", w.DWORD), ("tid", w.DWORD)]
class BL(ctypes.Structure): _fields_ = [("a", ctypes.c_int64), ("b", ctypes.c_int64), ("flags", w.DWORD), ("mn", ctypes.c_size_t), ("mx", ctypes.c_size_t), ("n", w.DWORD), ("af", ctypes.c_size_t), ("pr", w.DWORD), ("sc", w.DWORD)]
class XL(ctypes.Structure): _fields_ = [("b", BL), ("io", ctypes.c_uint64 * 6), ("m", ctypes.c_size_t * 4)]


def die(what): print("ue_desktop:", what, "failed, Windows error", ctypes.get_last_error(), file=sys.stderr); sys.exit(97)


u.CreateDesktopExW.restype = w.HANDLE; u.CreateDesktopExW.argtypes = [w.LPCWSTR, P, P, w.DWORD, w.DWORD, P, w.ULONG, P]
k.CreateJobObjectW.restype = w.HANDLE; k.CreateJobObjectW.argtypes = [P, w.LPCWSTR]; k.SetInformationJobObject.argtypes = [w.HANDLE, ctypes.c_int, P, w.DWORD]; k.AssignProcessToJobObject.argtypes = [w.HANDLE, w.HANDLE]
k.CreateProcessW.argtypes = [w.LPCWSTR, w.LPWSTR, P, P, w.BOOL, w.DWORD, P, w.LPCWSTR, P, P]; k.ResumeThread.argtypes = [w.HANDLE]; k.WaitForSingleObject.argtypes = [w.HANDLE, w.DWORD]; k.GetExitCodeProcess.argtypes = [w.HANDLE, P]; k.TerminateProcess.argtypes = [w.HANDLE, w.UINT]
D = u.CreateDesktopExW("Summit8000Render", None, None, 0, 0x01FF, None, 20480, None) or die("making the desktop")      # 20 MB, as large as the normal one
J = k.CreateJobObjectW(None, None) or die("making the job"); x = XL(); x.b.flags = 0x2000                              # stop the program when this script ends
k.SetInformationJobObject(J, 9, ctypes.byref(x), ctypes.sizeof(x)) or die("setting the job")
s = SI(); s.cb = ctypes.sizeof(s); s.desktop = "Summit8000Render"; p = PI(); cmd = ctypes.create_unicode_buffer(subprocess.list2cmdline(sys.argv[1:]))
k.CreateProcessW(None, cmd, None, None, False, 0x4 | 0x08000000, None, None, ctypes.byref(s), ctypes.byref(p)) or die("starting the program")
if not k.AssignProcessToJobObject(J, p.p): k.TerminateProcess(p.p, 1); die("joining the job")
k.ResumeThread(p.t)
while k.WaitForSingleObject(p.p, 500) == 0x102: pass
c = w.DWORD(); k.GetExitCodeProcess(p.p, ctypes.byref(c)); sys.exit(min(c.value, 255))
