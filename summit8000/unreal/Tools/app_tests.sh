#!/usr/bin/env bash
# Run the combined app's self-test in both layouts and collect logs. Usage: Tools/app_tests.sh [peak]
# Closes only the windows it opened (their command line carries the self-test switch), never one a person is using.
cd "$(dirname "$0")/.." || exit 2; ROOT=$(pwd -W); P=${1:-Everest}
OPEN=$(powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter \"name='UnrealEditor.exe'\" | Measure-Object).Count")
[ "${OPEN:-0}" -gt 0 ] && { echo "an Unreal window is open ($OPEN); not starting the tests"; exit 3; }
for m in "right+top" "overlay"; do
  n=$(echo $m | tr -d '+'); rm -f Saved/Logs/Summit8000.log
  powershell -NoProfile -Command "Start-Process -FilePath '$ROOT/Combined.bat' -ArgumentList '$P','$m','selftest' -WorkingDirectory '$ROOT'"
  for i in $(seq 1 100); do sleep 6; grep -aq "SELF TEST finished" Saved/Logs/Summit8000.log 2>/dev/null && break; done; sleep 3
  grep -a "LogS8KEmbed" Saved/Logs/Summit8000.log | cut -c12-300 > Generated/logs/selftest_$n.txt
  echo "$m: $(grep -c 'SELF TEST PASS' Generated/logs/selftest_$n.txt) pass, $(grep -c 'SELF TEST FAIL' Generated/logs/selftest_$n.txt) fail"; grep "FAIL\|Frame rate\|Flight\|Level of" Generated/logs/selftest_$n.txt
  powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"name='UnrealEditor.exe'\" | Where-Object { \$_.CommandLine -match 'S8KEmbed' -and \$_.CommandLine -match 'selftest' } | ForEach-Object { Stop-Process -Id \$_.ProcessId -Force }"; sleep 4
done
