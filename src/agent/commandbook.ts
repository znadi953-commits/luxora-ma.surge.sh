/* The command book — the shell, in one page, in this site's own words.

   The coverage follows jlevy/the-art-of-command-line (162k stars, one page, "master the command
   line"). Its text is CC BY-SA 4.0, so nothing of its prose is copied here: the commands are
   facts, the explanations are written for Zin, and the notes say what a person actually needs at
   the moment they type the thing. The credits and the licence line are in src/skills/NOTICE.md.

   Why a book at all instead of a longer system prompt: a 40 KB README in every request would cost
   the user tokens and drown the actual question. This is a small, indexed reference the agent
   searches when the question is about the shell — and a page a person can read without an agent.

   Every entry carries `danger` when running it can lose data, lock a machine or change state that
   is not easy to undo. The agent is told to warn before those, and the page marks them. */

export type CommandSection =
  | "basics"
  | "everyday"
  | "files"
  | "debug"
  | "oneliners"
  | "obscure"
  | "platform";

export type CommandEntry = {
  id: string;
  section: CommandSection;
  /** what the command is for, in one line */
  title: string;
  /** the thing to type — exactly as it should be typed */
  command: string;
  /** the explanation: what it does, and the trap if there is one */
  note: string;
  /** set when it can lose data, lock you out, or change state that is hard to undo */
  danger?: string;
  /** words that should find this entry (Darija, French, synonyms) */
  also?: string[];
};

export const SECTIONS: { id: CommandSection; label: string; note: string }[] = [
  { id: "basics", label: "Basics", note: "the four commands you will type a hundred times a day" },
  { id: "everyday", label: "Every day", note: "files, search, history, jobs, permissions" },
  { id: "files", label: "Files & data", note: "text, JSON, CSV, pipes, xargs, archives" },
  { id: "debug", label: "Debugging", note: "what is running, what is listening, what is slow" },
  { id: "oneliners", label: "One-liners", note: "the combinations worth memorising" },
  { id: "obscure", label: "Obscure but useful", note: "the tools nobody mentions and everybody needs" },
  { id: "platform", label: "Platforms", note: "macOS and Windows differences that bite" },
];

export const COMMANDS: CommandEntry[] = [
  /* ─────────────── basics ─────────────── */
  {
    id: "man",
    section: "basics",
    title: "Read the manual before guessing",
    command: "man ls        # q to quit · /word to search · n for the next hit",
    note: "Every program ships its own manual. If `man` is not installed (some minimal images), `ls --help` and `help` builtins cover most of it.",
    also: ["help", "documentation", "kifach", "aide"],
  },
  {
    id: "which",
    section: "basics",
    title: "Which program is actually running",
    command: "type -a python3     # every match on PATH, not just the first",
    note: "`which` lies when there is an alias or a function in the way; `type -a` says what the shell will really run, and in what order.",
    also: ["path", "version", "which python"],
  },
  {
    id: "cd-back",
    section: "basics",
    title: "Jump back to where you were",
    command: "cd -",
    note: "Prints the directory it takes you to. Faster than retyping a long path, and it works between any two directories.",
    also: ["previous directory", "cd"],
  },
  {
    id: "history-search",
    section: "basics",
    title: "Search your own history",
    command: "Ctrl-R          # type part of an old command, Enter runs it\nhistory | grep ssh",
    note: "Ctrl-R is incremental: keep typing to narrow it, press it again to walk older matches. In bash, `!$` is the last argument of the previous command and `!!` repeats it whole.",
    also: ["previous command", "repeat", "history"],
  },
  {
    id: "tee",
    section: "basics",
    title: "See the output and keep it",
    command: "make 2>&1 | tee build.log | grep -i error",
    note: "`tee` writes to a file and to the screen at once. `2>&1` sends errors into the same pipe — without it, a failing build prints nothing to the file.",
    also: ["log", "save output", "errors"],
  },
  {
    id: "set-e",
    section: "basics",
    title: "A script that stops on the first failure",
    command: "#!/usr/bin/env bash\nset -euo pipefail     # exit on error, on unset variable, on a failed pipe stage",
    note: "Without these three flags a script keeps going after a failure and reports success. `-x` adds a trace of every line while you debug it.",
    also: ["bash script", "pipeline", "echec"],
  },
  {
    id: "shebang",
    section: "basics",
    title: "Portable shebang",
    command: "#!/usr/bin/env bash",
    note: "`#!/bin/bash` breaks where bash lives elsewhere (macOS, NixOS, some containers). `env` finds it on PATH.",
    also: ["script start", "portable"],
  },

  /* ─────────────── everyday ─────────────── */
  {
    id: "ls-lah",
    section: "everyday",
    title: "A directory listing that answers questions",
    command: "ls -lah --color=auto        # -h sizes a human can read · -a dotfiles · -t newest first",
    note: "Add `-S` to sort by size, `-r` to reverse, `-d */` to list only directories. On macOS `ls` has no `--color`; use `ls -lahG` there.",
    also: ["list files", "size", "directory"],
  },
  {
    id: "find-name",
    section: "everyday",
    title: "Find files by name, then act on them",
    command: "find . -name '*.log' -mtime +7 -print\nfind . -name '*.log' -mtime +7 -delete",
    note: "Run the `-print` version first and read the list before you run `-delete`: `find` deletes exactly what it matched, including files you forgot existed.",
    danger: "The `-delete` version removes files with no undo and no bin. Always run `-print` first.",
    also: ["search files", "delete old", "chercher"],
  },
  {
    id: "grep-r",
    section: "everyday",
    title: "Search inside files, with the line number",
    command: "grep -rn --include='*.ts' 'TODO' src/",
    note: "`-r` recursive, `-n` line numbers, `-i` ignore case, `-l` names only, `-C 3` three lines of context. `rg` (ripgrep) is the same job, much faster, and skips binaries and .gitignore by default.",
    also: ["search text", "ripgrep", "chercher dans les fichiers"],
  },
  {
    id: "chmod",
    section: "everyday",
    title: "Permissions, in the order you should think about them",
    command: "chmod 644 file.txt     # owner writes, everyone reads (the normal default)\nchmod 755 script.sh    # + execute for everybody (a script or a directory)\nchmod u+x script.sh    # just add execute for me",
    note: "Read = 4, write = 2, execute = 1, in three groups (owner, group, others). Directories need `x` to be entered. `chmod -R 777` is how a small permission problem becomes a security problem.",
    danger: "`chmod -R 777` on a web root or a home directory makes private files world-readable. Prefer the narrowest mode that works.",
    also: ["permissions", "executable", "droits"],
  },
  {
    id: "chown",
    section: "everyday",
    title: "Change who owns a file",
    command: "sudo chown -R \"$USER\":\"$USER\" ~/project",
    note: "Use it when you accidentally created root-owned files (a container, a bad `sudo`), not as a routine fix. The quotes keep the shell from expanding a name with a space.",
    danger: "`chown -R` on `/` or on a system directory can make the machine unbootable. Check the path twice.",
    also: ["owner", "root files", "proprietaire"],
  },
  {
    id: "du-sort",
    section: "everyday",
    title: "What is eating the disk",
    command: "du -sh * 2>/dev/null | sort -h | tail -20\ndf -h",
    note: "`du -sh *` is per item in the current directory; `du -xhd1 /` is one level of the whole disk without crossing filesystems. `ncdu` is the same thing, interactive and faster to read.",
    also: ["disk full", "space", "espace disque"],
  },
  {
    id: "tar",
    section: "everyday",
    title: "Archives, both directions",
    command: "tar -czf backup.tar.gz folder/      # create (c) gzip (z) file (f)\ntar -xzf backup.tar.gz -C /tmp/     # extract here (x) into /tmp",
    note: "Order matters: `f` takes the next word as the file name, so it belongs last. `-tzf` lists the contents without extracting — do that before extracting an archive you did not make.",
    also: ["zip", "archive", "extract", "decompresser"],
  },
  {
    id: "rsync",
    section: "everyday",
    title: "Copy a lot of files, resumably",
    command: "rsync -avh --progress src/ user@host:/dest/",
    note: "The trailing slash on `src/` copies its contents; without it you get `src` inside `dest`. `--delete` makes the destination an exact mirror, which means deletes too — run it with `-n` (dry run) first.",
    danger: "`rsync --delete` removes files at the destination that are not at the source. Run with `-n` first.",
    also: ["backup", "copy", "synchronize", "copie"],
  },
  {
    id: "ssh-tunnel",
    section: "everyday",
    title: "An SSH tunnel to a service that is only local",
    command: "ssh -N -L 5433:localhost:5432 user@host    # local port 5433 → host's 5432",
    note: "`-N` no shell, `-L` forward. Useful for reaching a database that only listens on the server's loopback. `-R` is the same in reverse.",
    also: ["tunnel", "port forward", "database remote"],
  },
  {
    id: "scp",
    section: "everyday",
    title: "One file to or from a server",
    command: "scp file.txt user@host:/tmp/\nscp user@host:/var/log/app.log .",
    note: "For anything bigger or repeated, `rsync -avh` continues after a drop where `scp` starts again from zero.",
    also: ["upload", "download", "copy remote"],
  },
  {
    id: "jobs",
    section: "everyday",
    title: "Background work and coming back to it",
    command: "long-job &      # start in the background\njobs            # what is running\nCtrl-Z then bg  # suspend, then continue in the background\nfg              # bring it back",
    note: "`nohup cmd &` survives a closed terminal; `disown` detaches a job you already started. Under a real terminal use `tmux` or `screen` and stop worrying about drops.",
    also: ["background", "nohup", "terminal closed"],
  },
  {
    id: "env-var",
    section: "everyday",
    title: "Set a variable for one command only",
    command: "NODE_ENV=production node server.js\nFOO=bar some-script     # not exported to anything else",
    note: "`export FOO=bar` makes it last for the whole shell. `printenv` lists what is set; `env -i cmd` runs with an empty environment, which is how you reproduce a mystery.",
    also: ["environment", "variable", "export"],
  },
  {
    id: "alias",
    section: "everyday",
    title: "A shortcut you will use daily",
    command: "alias ll='ls -lah'\nalias gs='git status -sb'   # put them in ~/.bashrc or ~/.zshrc to keep them",
    note: "Alias the short things you retype, not the dangerous ones: an alias that hides `-rf` behind a friendly name is how people delete the wrong directory.",
    also: ["shortcut", "raccourci"],
  },
  {
    id: "xargs",
    section: "everyday",
    title: "Run a command on every match",
    command: "grep -rlZ 'old-api' . | xargs -0 sed -i 's/old-api/new-api/g'",
    note: "`-0`/`-Z` pair up null-delimited names so spaces in file names do not break the command. Test with `| xargs -0 echo` first. `find -exec{} +` is an alternative with no quoting traps.",
    also: ["batch", "many files", "sed on many"],
  },
  {
    id: "watch",
    section: "everyday",
    title: "Watch something change",
    command: "watch -n 2 'df -h /var'",
    note: "Redraws every 2 s. `watch -d` highlights what changed since the last draw — the fastest way to find which line is moving.",
    also: ["monitor", "realtime", "changement"],
  },

  /* ─────────────── files and data ─────────────── */
  {
    id: "jq",
    section: "files",
    title: "Read JSON without writing a program",
    command: "curl -s api/data | jq '.items[] | {id, name}'\njq -r '.users[].email' users.json",
    note: "`-r` prints raw strings without quotes. `jq 'keys'` on an unknown object tells you what you can ask for; `jq '.[0]'` takes the first element.",
    also: ["json", "api", "parse"],
  },
  {
    id: "csv",
    section: "files",
    title: "Cut a column out of a CSV",
    command: "cut -d, -f2,5 data.csv        # fields 2 and 5, comma separated\ncolumn -t -s, data.csv | less  # read it aligned",
    note: "`cut` breaks on quoted commas. When the file has them, `csvcut -c 2,5` (csvkit) or `mlr --csv cut -f 2,5` is the honest tool.",
    also: ["excel", "tsv", "column"],
  },
  {
    id: "sort-uniq",
    section: "files",
    title: "Count the unique values",
    command: "awk '{print $9}' access.log | sort | uniq -c | sort -rn | head -20",
    note: "The idiom is always the same: extract a field, `sort` (uniq only sees neighbours), `uniq -c` to count, `sort -rn` to rank. Add `-f` to `uniq` to ignore case.",
    also: ["duplicates", "count", "top"],
  },
  {
    id: "sed-replace",
    section: "files",
    title: "Replace text in place",
    command: "sed -i.bak 's/old/new/g' file.txt      # macOS: sed -i '' 's/old/new/g' file.txt",
    note: "`-i.bak` leaves a backup next to the file — that backup is the undo. GNU and BSD sed disagree on `-i`: on macOS it takes an argument, on Linux it does not.",
    danger: "In-place editing overwrites the original. Keep the `.bak` (or run the change on a copy) until you have read the result.",
    also: ["replace", "remplacer", "substitute"],
  },
  {
    id: "awk-sum",
    section: "files",
    title: "Add up a column",
    command: "awk -F, '{sum += $3} END {print sum}' sales.csv",
    note: "`-F` sets the separator, `$3` is the third field, `END` runs once after the last line. For anything more complicated, this is where you reach for Python.",
    also: ["sum", "total", "calcul"],
  },
  {
    id: "head-tail",
    section: "files",
    title: "Follow a log",
    command: "tail -f -n 100 app.log      # last 100 lines, then live\ntail -f app.log | grep -i --line-buffered error",
    note: "`grep` buffers when it writes to a pipe; `--line-buffered` makes it print as it matches, not in 4 KB chunks.",
    also: ["log", "live", "follow"],
  },
  {
    id: "diff",
    section: "files",
    title: "What changed between two files",
    command: "diff -u old.txt new.txt | less        # -u: unified, the format patches use\ndiff -ru olddir/ newdir/              # whole trees",
    note: "`git diff --no-index a b` gives the same with colour and word-level highlighting, without a repository.",
    also: ["compare", "difference", "changement"],
  },
  {
    id: "ln",
    section: "files",
    title: "A link instead of a copy",
    command: "ln -s /real/path/thing ./thing   # symbolic: survives across disks\nln /real/file ./hard              # hard: same inode, same disk only",
    note: "Use the absolute path for a symlink unless you are sure the relative one will keep resolving after moves. `ls -l` shows where a symlink points.",
    also: ["symlink", "shortcut", "lien"],
  },
  {
    id: "split",
    section: "files",
    title: "Split a huge file into usable pieces",
    command: "split -l 100000 big.csv part_ --additional-suffix=.csv",
    note: "`-b 10M` splits by size instead of lines. `cat part_*` puts it back together.",
    also: ["chunk", "divide", "gros fichier"],
  },
  {
    id: "tr-tr",
    section: "files",
    title: "Characters, not words",
    command: "tr -d '\\r' < win.txt > unix.txt     # strip Windows line endings\ntr '[:upper:]' '[:lower:]' < in > out",
    note: "`tr` works per character and only through pipes — it never edits the file in place. `dos2unix` is the specialist for the first line.",
    also: ["windows line endings", "crlf", "lowercase"],
  },
  {
    id: "paste",
    section: "files",
    title: "Two files side by side",
    command: "paste names.txt phones.txt | column -t -s$'\\t'",
    note: "The join is by line number, not by key. For a real join on a field, `join` (files must be sorted) or a two-line Python script.",
    also: ["join", "columns", "merge"],
  },

  {
    id: "rename-batch",
    section: "everyday",
    title: "Rename a whole folder, without a loop of typos",
    command: "for f in *.jpeg; do mv -- \"$f\" \"${f%.jpeg}.jpg\"; done\n# or, if rename is installed (Linux perl version):\nrename 's/\\.jpeg$/.jpg/' *.jpeg\n# Windows PowerShell:\nGet-ChildItem *.jpeg | Rename-Item -NewName { $_.Name -replace '\\.jpeg$','.jpg' }",
    note: "`${f%.jpeg}` strips the suffix, which is why this cannot run twice by accident. Dry run first: `for f in *.jpeg; do echo mv -- \"$f\" \"${f%.jpeg}.jpg\"; done`. The `--` stops a file called `-something` being read as a flag.",
    danger: "A wrong pattern renames every file in the folder. Run the `echo` version and read the list before removing it.",
    also: ["rename files", "mv", "extension", "smiya", "bdel smiya"],
  },
  /* ─────────────── debugging ─────────────── */
  {
    id: "ps",
    section: "debug",
    title: "What is running, and who owns it",
    command: "ps aux | grep -v grep | grep node\nps -eo pid,ppid,pcpu,pmem,etime,cmd --sort=-pcpu | head",
    note: "`ps -ef` on BSD/macOS, `ps aux` on Linux — both usually work. `pgrep -af node` is the same without the `grep -v grep` ritual.",
    also: ["process", "cpu", "memory"],
  },
  {
    id: "kill",
    section: "debug",
    title: "Stop a process, gently first",
    command: "kill 12345        # SIGTERM: ask it to stop (it can save state)\nkill -9 12345     # SIGKILL: no saving, no cleanup — last resort",
    note: "A process that ignores SIGTERM is usually stuck in the kernel; SIGKILL leaves its temp files and locks behind. `pkill -f 'pattern'` kills by command line, which is easy to misfire.",
    danger: "`kill -9` and `pkill -f` can hit the wrong process — check the pid with `ps -p <pid>` first.",
    also: ["stop", "freeze", "process"],
  },
  {
    id: "lsof",
    section: "debug",
    title: "What is on this port",
    command: "lsof -i :3000        # macOS and Linux, one pid per line\nss -ltnp | grep 3000 # Linux, no lsof needed",
    note: "`EADDRINUSE` is this command's whole reason to exist: find the pid holding the port, decide with `ps -p`, then stop it.",
    also: ["port", "address in use", "listen"],
  },
  {
    id: "strace",
    section: "debug",
    title: "What a program is actually doing",
    command: "strace -f -e trace=file,network -p 1234        # Linux\nsudo dtruss -p 1234                            # macOS (needs SIP off for some calls)",
    note: "Read the last 20 lines before it hung: the file it cannot open, the address it cannot reach. Filter with `-e` or the output is unreadable.",
    also: ["trace", "syscall", "why stuck"],
  },
  {
    id: "dmesg",
    section: "debug",
    title: "When the kernel, not the app, is the problem",
    command: "dmesg -T | tail -50        # -T: real timestamps\njournalctl -xe --since '10 min ago'",
    note: "OOM kills, disk errors, USB problems and container kills show up here, not in the app's log. On a Linux box `journalctl -u service -f` is the app log when systemd runs it.",
    also: ["kernel", "oom", "systemd", "journal"],
  },
  {
    id: "curl-v",
    section: "debug",
    title: "See a request end to end",
    command: "curl -sv https://api.example.com/health -o /dev/null\ncurl -o /dev/null -s -w '%{http_code} %{time_total}s\\n' URL",
    note: "`-v` prints the request headers, the TLS handshake and the response headers; `-w` gives you the numbers (status, total time, time to first byte) that a monitor needs.",
    also: ["http", "request", "api", "headers"],
  },
  {
    id: "dig",
    section: "debug",
    title: "Is it DNS?",
    command: "dig +short example.com\ndig +trace example.com | tail -20",
    note: "Nine times out of ten when a site 'is down' for one person, DNS is the answer. `+trace` shows which nameserver dropped the ball; `resolvectl status` (Linux) or `scutil --dns` (macOS) shows what the machine really uses.",
    also: ["dns", "resolve", "site down"],
  },
  {
    id: "time",
    section: "debug",
    title: "Where the time went",
    command: "time command\ncurl -o /dev/null -s -w 'connect %{time_connect} · tls %{time_appconnect} · total %{time_total}\\n' URL",
    note: "`time` splits real / user / sys: a lot of `sys` means I/O or syscalls, a lot of `user` means the CPU, and real much larger than both means waiting.",
    also: ["slow", "benchmark", "performance"],
  },
  {
    id: "disk-full",
    section: "debug",
    title: "The disk is full and `df` says it is not",
    command: "lsof +L1 | head -20      # files still open after being deleted",
    note: "A process holding a deleted file keeps the space. Restart that process and the space comes back — no need to reboot.",
    also: ["disk full", "deleted file", "space"],
  },

  {
    id: "cron-schedule",
    section: "everyday",
    title: "Run something on a schedule",
    command: "crontab -l                                    # what is scheduled now\ncrontab -e                                    # edit it\n*/15 * * * * /usr/bin/bash /home/me/job.sh >> /home/me/job.log 2>&1",
    note: "Five fields: minute hour day-of-month month day-of-week. Cron has a tiny environment — no PATH from your shell, no ~ — so use absolute paths and send the output to a log, or you will never know why it failed. `systemd` timers are the modern equivalent with real logs.",
    danger: "`crontab -r` deletes the whole table without asking. Export it first: `crontab -l > cron.backup`.",
    also: ["schedule", "cron", "tache planifiee", "every day"],
  },
  {
    id: "systemd-service",
    section: "everyday",
    title: "A service on Linux: status, logs, restart",
    command: "systemctl status myapp\njournalctl -u myapp -f --since '10 min ago'\nsudo systemctl restart myapp",
    note: "`status` gives the last lines and the exit code, the journal gives the whole story. `systemctl --user` for services that belong to your account, not the machine. On a container there is no systemd — the process is PID 1 and its output is the log.",
    also: ["systemd", "service", "restart", "journalctl"],
  },
  /* ─────────────── one-liners ─────────────── */
  {
    id: "http-server",
    section: "oneliners",
    title: "Serve the current folder over HTTP",
    command: "python3 -m http.server 8000        # then open http://localhost:8000",
    note: "No install, no config. `npx serve .` does the same with directory listing off. Neither is a production server; both are perfect for testing a built page.",
    also: ["server", "local", "preview"],
  },
  {
    id: "json-pretty",
    section: "oneliners",
    title: "Pretty-print anything",
    command: "python3 -m json.tool < data.json | less\njq . data.json            # same, with colour, if jq is installed",
    note: "`xmllint --format` for XML. Large file? `head -c 200000 | python3 -m json.tool` before the pipe.",
    also: ["format", "pretty", "readable"],
  },
  {
    id: "port-scan-own",
    section: "oneliners",
    title: "Which ports are open on this machine",
    command: "ss -ltnp                     # Linux\nlsof -nP -iTCP -sTCP:LISTEN  # macOS",
    note: "This is auditing your own machine. Scanning a machine you do not own is a different activity with legal consequences — do not do it because a command was easy to paste.",
    also: ["ports", "listen", "open"],
  },
  {
    id: "biggest-dirs",
    section: "oneliners",
    title: "The ten biggest directories under a path",
    command: "du -h --max-depth=1 /var 2>/dev/null | sort -h | tail -10",
    note: "Drop `--max-depth` on macOS (`du -hxd1`) or use `ncdu /var`, which is interactive and tells you before you start deleting.",
    also: ["space", "largest", "disk"],
  },
  {
    id: "replace-in-files",
    section: "oneliners",
    title: "Replace across a folder, safely",
    command: "grep -rl 'OLD' . | xargs sed -i.bak 's/OLD/NEW/g'",
    note: "The `grep -rl` decides which files are touched, so run it alone first and count them. `git diff --stat` after the change is the proof of what moved.",
    danger: "This rewrites every match in place. Run the `grep -rl` part first, and keep the `.bak` files until you have read the diff.",
    also: ["bulk replace", "refactor", "remplacer partout"],
  },
  {
    id: "extract-archive",
    section: "oneliners",
    title: "One command to unpack almost anything",
    command: "tar -xf file.tar.gz && echo ok   # GNU tar detects the compression by itself",
    note: "For zip it is `unzip file.zip`; for 7z `7z x file.7z`; for rar `unrar x file.rar`. `-t` instead of `-x` lists first.",
    also: ["unzip", "untar", "extract"],
  },
  {
    id: "cheat",
    section: "oneliners",
    title: "A one-page reminder of the flags you forget",
    command: "curl -s cheat.sh/tar | less\ncurl -s cht.sh/python/sort+dict",
    note: "cheat.sh answers with examples, not prose. `tldr tar` does the same offline once the client is installed — better than `man` when you need one example now.",
    also: ["tldr", "examples", "remember flags"],
  },

  /* ─────────────── obscure but useful ─────────────── */
  {
    id: "ncdu",
    section: "obscure",
    title: "Browse the disk instead of reading about it",
    command: "ncdu /var",
    note: "Arrow keys to walk, `d` to delete, `?` for help. It builds an index once and then moves instantly — the answer to 'why is the disk full' in ten seconds.",
    also: ["disk", "space", "browse"],
  },
  {
    id: "htop",
    section: "obscure",
    title: "A process list a human can read",
    command: "htop        # F6 sort, F4 filter, F9 kill, q quit",
    note: "`btop` and `bottom` are the newer equivalents with better graphs. All of them are the same information as `ps aux`, arranged for a person.",
    also: ["top", "cpu", "memory"],
  },
  {
    id: "tree",
    section: "obscure",
    title: "The shape of a folder",
    command: "tree -L 2 -I 'node_modules|.git' .",
    note: "`-L` depth, `-I` what to ignore, `-h` sizes, `--du` size of each subtree. `find . -maxdepth 2 -type d` is the version that exists everywhere.",
    also: ["structure", "folders", "arborescence"],
  },
  {
    id: "entr",
    section: "obscure",
    title: "Run something when a file changes",
    command: "ls *.py | entr -c python3 test.py",
    note: "`-c` clears the screen, `-r` restarts the child instead of waiting. This is the poor cousin of every watch/reload mode, and it works with any command.",
    also: ["watch files", "reload", "auto-run"],
  },
  {
    id: "socat",
    section: "obscure",
    title: "A pipe between almost anything",
    command: "socat TCP-LISTEN:9000,fork,reuseaddr -",
    note: "The Swiss army knife of sockets: a TCP listener that prints to stdout, a bridge between two protocols, a file exposed as a port. Powerful enough to be dangerous — bind it to localhost while you experiment.",
    also: ["socket", "proxy", "listen"],
  },
  {
    id: "parallel",
    section: "obscure",
    title: "Run many jobs at once, with a limit",
    command: "ls *.mp4 | parallel -j4 ffmpeg -i {} {.}.webm",
    note: "GNU parallel is the tool, `xargs -P 4` is the poor version that is usually already installed. Both need a ceiling: without one, you open a hundred processes and the machine crawls.",
    also: ["batch", "parallel", "jobs"],
  },
  {
    id: "pbcopy",
    section: "obscure",
    title: "Into the clipboard, out of the clipboard",
    command: "pbcopy < file.txt        # macOS\nwl-copy < file.txt       # Wayland\nxclip -selection c < file.txt   # X11",
    note: "`pbpaste`/`wl-paste`/`xclip -o` read it back. The fastest way to get a command from a remote machine into a chat.",
    also: ["clipboard", "copy", "coller"],
  },
  {
    id: "ssh-config",
    section: "obscure",
    title: "Stop typing the whole ssh command",
    command: "Host prod\n  HostName 203.0.113.10\n  User deploy\n  IdentityFile ~/.ssh/prod_ed25519",
    note: "In `~/.ssh/config`, then `ssh prod` is the whole command. `ssh -v` when it fails; `ssh -o BatchMode=yes` to fail instead of prompting, which is what a script needs.",
    also: ["ssh alias", "host", "server"],
  },
  {
    id: "dupes",
    section: "obscure",
    title: "Find duplicate files by content",
    command: "fdupes -r ~/photos",
    note: "It compares by hash, not by name, so the same photo at three paths shows up once. `-d` lets it delete the extras — read the list first.",
    also: ["duplicates", "same file", "toiles"],
  },
  {
    id: "expect",
    section: "obscure",
    title: "Answer prompts in an interactive command",
    command: "ssh-keygen -t ed25519 -C \"me@host\" -f ~/.ssh/id_ed25519 -N ''",
    note: "Before reaching for `expect`, check for a flag: most interactive tools take `-y`, `-q` or `-N` and should be scripted that way. `expect` is for the ones that refuse.",
    also: ["automation", "non interactive", "prompts"],
  },
  {
    id: "jstack-tip",
    section: "obscure",
    title: "What a stuck service is waiting on",
    command: "cat /proc/1234/stack 2>/dev/null    # kernel side\ngdb -p 1234 -batch -ex 'thread apply all bt'",
    note: "A painstakingly fast way to tell a deadlock from a slow query. Treat a production pid gently: the process stops while gdb holds it.",
    also: ["hung", "deadlock", "stack"],
  },
  {
    id: "ssh-key",
    section: "obscure",
    title: "A key that does one thing",
    command: "ssh-keygen -t ed25519 -C 'deploy@server' -f ~/.ssh/deploy\n# in authorized_keys, restrict it:\ncommand=\"/usr/bin/git-shell\",no-pty,no-port-forwarding ssh-ed25519 AAAA… deploy",
    note: "`from=`, `command=`, `no-pty` in `authorized_keys` turn a key from 'the whole machine' into 'this one job'. A key that can only run one command cannot be used to run another.",
    also: ["ssh key", "security", "deploy key"],
  },

  /* ─────────────── platforms ─────────────── */
  {
    id: "mac-sed",
    section: "platform",
    title: "macOS `sed -i` wants an argument",
    command: "sed -i '' 's/old/new/g' file      # macOS — the empty quotes mean 'no backup'\nsed -i 's/old/new/g' file          # Linux",
    note: "Same tool, different contract. If a script has to run on both, use `perl -pi -e` or a case on `uname`.",
    also: ["macos", "bsd", "sed"],
  },
  {
    id: "mac-open",
    section: "platform",
    title: "Open things from the terminal on macOS",
    command: "open .              # the folder in Finder\nopen -a 'Visual Studio Code' .\nopen http://localhost:3000",
    note: "On Linux the equivalents are `xdg-open` (desktop) and `wslview` (WSL). This is the shortest path from a build output to your eyes.",
    also: ["finder", "macos", "xdg-open"],
  },
  {
    id: "mac-pbcopy",
    section: "platform",
    title: "macOS-specific tools worth knowing",
    command: "mdfind 'kind:pdf budget'     # Spotlight from the shell\npmset -g batt                # battery\ncaffeinate -t 3600           # keep awake for an hour",
    note: "These are documented in `man` pages people never open. `caffeinate` is the one to remember when a long upload keeps dying.",
    also: ["macos", "spotlight", "battery"],
  },
  {
    id: "windows-tools",
    section: "platform",
    title: "A real Unix toolchain on Windows",
    command: "wsl --install          # Windows Subsystem for Linux, no dual boot\nwinget install Git.Git ripgrep jq",
    note: "WSL gives you the actual tools, not imitations — the fastest route to the commands above on Windows. In native PowerShell, `Get-ChildItem` etc. have aliases but the flags are different; do not paste bash flags into PowerShell and expect them to work.",
    also: ["windows", "wsl", "powershell"],
  },
  {
    id: "path-trap",
    section: "platform",
    title: "When a command 'does not exist' but is installed",
    command: "echo \"$PATH\" | tr ':' '\\n'\ncommand -v mytool || echo 'not on PATH'",
    note: "Three causes: not on PATH, not executable (`chmod +x`), or the shell hashed an old location (`hash -r`). `command -v` answers which of the three it is.",
    also: ["command not found", "path", "not found"],
  },
];

export const COMMAND_COUNT = COMMANDS.length;

/** The words people actually use in Darija and French, mapped to the English a command is
    indexed under. A person asking "bghit nbeddel old-api" is asking for sed; "chkoun shad port"
    is asking about lsof. Without this the book answers in English to an Arabic question. */
const SYNONYMS: Record<string, string> = {
  nbeddel: "replace sed substitute",
  beddel: "replace sed",
  nbadal: "replace",
  tbdel: "replace",
  nms7: "delete remove",
  nmsah: "delete remove",
  tmsah: "delete",
  msah: "delete",
  nl9a: "find search files",
  n9elleb: "find search grep",
  qelleb: "search grep",
  chercher: "find search grep",
  chkoun: "which who process pid",
  shad: "hold port listen pid",
  mbloke: "stuck hung kill",
  nw9ef: "stop kill",
  nqte3: "kill stop",
  qte3: "kill cut",
  kayakhod: "usage size take",
  "3mer": "full space disk",
  ntabbe3: "follow tail log",
  tabe3: "follow tail",
  sift: "send copy upload",
  nsift: "send copy upload",
  copie: "copy scp rsync",
  khdem: "run execute chmod",
  permissions: "chmod",
  executable: "chmod",
  connexion: "ssh network",
  sra9a: "steal security", // eslint-disable-line
  drwa: "rights permissions",
  droits: "chmod permissions",
  espace: "space disk",
  disque: "disk space",
  fichier: "file",
  fichiers: "file find",
  dossier: "directory folder ls",
  erreur: "error log grep",
  errors: "error log grep",
  logs: "log tail",
  reseau: "network dns curl",
  reseaux: "network",
  adresse: "ip dns address",
  lien: "link ln url",
  archive: "tar zip archive",
  sauvegarde: "backup rsync tar",
  vitesse: "speed time slow",
  lourd: "big size du",
};

/** Words that should not dominate a search: they appear in everything. */
const STOP = new Set(["the", "a", "an", "of", "to", "in", "on", "for", "and", "with", "how", "do", "i", "my", "is", "it", "kifach", "ch7al", "wach", "dyal", "fi", "b", "l", "command", "linux"]);

function tokenize(query: string): string[] {
  const base = query
    .toLowerCase()
    .split(/[^a-z0-9_.+-]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length > 1 && !STOP.has(token));
  /* a Darija or French verb carries the English terms the entries are written in */
  const expanded = base.flatMap((token) => {
    const mapped = SYNONYMS[token];
    return mapped ? [token, ...mapped.split(" ")] : [token];
  });
  return [...new Set(expanded)];
}

/** Search the book: exact command words win, then titles, then notes, then the Darija synonyms. */
export function searchCommands(query: string, limit = 6): CommandEntry[] {
  const tokens = tokenize(query);
  if (!tokens.length) return [];
  const scored = COMMANDS.map((entry) => {
    const command = entry.command.toLowerCase();
    const title = entry.title.toLowerCase();
    const note = entry.note.toLowerCase();
    const also = (entry.also ?? []).join(" ").toLowerCase();
    const id = entry.id.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (command.includes(token)) score += 6;
      if (id.includes(token)) score += 5;
      if (title.includes(token)) score += 4;
      if (also.includes(token)) score += 3;
      if (note.includes(token)) score += 1;
      if (entry.section.includes(token)) score += 1;
    }
    return { entry, score };
  })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((row) => row.entry);
}

/** Everything in one section, for the page and for the agent's "show me the basics". */
export function commandsIn(section: CommandSection): CommandEntry[] {
  return COMMANDS.filter((entry) => entry.section === section);
}

/** The book as text for a prompt: short, ordered, and only what was asked for. */
export function commandsAsText(entries: CommandEntry[]): string {
  return entries
    .map((entry, index) => {
      const danger = entry.danger ? `\n   ⚠ ${entry.danger}` : "";
      return `${index + 1}. ${entry.title}\n   $ ${entry.command.replace(/\n/g, "\n   $ ")}\n   ${entry.note}${danger}`;
    })
    .join("\n\n");
}

/** Does this message ask how to do something in a terminal?
    The agent must not decide this by feel: the free models skip the book when the question is
    phrased casually in Darija ("kifach n3mel backup f tar.gz"). This is a cheap, deterministic
    check used to nudge the run before it starts. */
const SHELL_WORDS =
  /\b(bash|shell|terminal|console|command|commandes?|ligne de commande|grep|rg|find|sed|awk|xargs|chmod|chown|tar|gzip|unzip|zip|ssh|scp|rsync|curl|wget|jq|lsof|ss|netstat|dig|nslookup|ping|traceroute|systemctl|journalctl|crontab|cron|systemd|docker|kubectl|tmux|screen|nano|vim|htop|top|ps|kill|pkill|export|alias|sudo|apt|brew|npm|pnpm|pip|git|ln -s|du |df |tail -f|head -|awk|xargs|port|ports|dns|log|logs|permissions|chmod|debug)\b/i;
const SHELL_VERBS =
  /\b(kifach|kifa[ck]h|chkoun|chno|chnowa|3lach|wach|fin|ch7al|3tini|bghit|n9der|nkdar|how do i|how to|how can i|what is|which|comment (je |on )?(peux|fait|vois)|commande pour|quelle commande)/i;

export function looksLikeShellQuestion(text: string): boolean {
  const clean = text.trim();
  if (clean.length < 8) return false;
  /* a pasted error or a shell-ish noun on its own is enough, with a how/verb around it */
  return SHELL_WORDS.test(clean) && SHELL_VERBS.test(clean);
}
