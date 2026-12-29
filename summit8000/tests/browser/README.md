# Browser tests

Serve the repository root, then run the scripts against it.

```
cd /home/user/Milo && python3 -m http.server 8747
```

All scripts:

```
cd /home/user/Milo/summit8000 && BASE=http://127.0.0.1:8747/ SHOTS=/tmp/summit8000-shots node tests/browser/run-all.js
```

One script:

```
cd /home/user/Milo/summit8000 && BASE=http://127.0.0.1:8747/ SHOTS=/tmp/summit8000-shots node tests/browser/03-live.js
```

Final desktop screenshots to a separate folder (`final-<view>.png`):

```
cd /home/user/Milo/summit8000 && BASE=http://127.0.0.1:8747/ SHOTS=/tmp/summit8000-shots FINAL_SHOTS=/tmp/summit8000-final node tests/browser/06-wording-layout.js
```

Unit tests:

```
cd /home/user/Milo/summit8000 && node --test tests/*.test.js
```
