#!/usr/bin/env bash
# One graphics job at a time: runs Generated/jobs/*.sh, lowest name first, then moves each to Generated/jobs/done/.
# Drop a file with a lower number in to jump the queue. Create Generated/jobs/STOP to finish after the current job.
cd "$(dirname "$0")/.." || exit 2; J=Generated/jobs; L=Generated/jobs/worker.log
while ps -ef | grep -v grep | grep -q "queue22.sh"; do sleep 5; done
while [ ! -f $J/STOP ]; do
  f=$(ls $J/*.sh 2>/dev/null | head -1); [ -z "$f" ] && { sleep 5; continue; }
  if tasklist 2>/dev/null | grep -qi "UnrealEditor.exe"; then sleep 5; W=$((W+1)); [ $((W % 60)) = 1 ] && echo "JOB waiting: an Unreal window is open" >> $L; continue; fi
  W=0; n=$(basename "$f" .sh); mv "$f" $J/done/; echo "JOB START $n $(date +%H:%M)" >> $L
  bash $J/done/$n.sh > Generated/logs/job_$n.txt 2>&1; r=$?
  echo "JOB END $n $(date +%H:%M) exit $r; last: $(tail -1 Generated/logs/job_$n.txt | cut -c1-200)" >> $L
done; echo "JOB worker stopped" >> $L
