"""Tick a goal in docs/GOALS.md and add a one-line note: tick.py G-2.1 'note'"""
import sys
goal, note = sys.argv[1], sys.argv[2]
p = 'docs/GOALS.md'; s = open(p).read()
i = s.index(f"- [ ] **{goal}**"); j = s.index("\n", i)
# skip any "After M0" sub-bullets so the note sits under the goal's own notes
k = j
while s[k+1:k+5] == "  - ":
    k = s.index("\n", k+1)
s = s[:i] + s[i:j].replace("- [ ]", "- [x]", 1) + s[j:k] + f"\n  - *Note:* {note}" + s[k:]
open(p, 'w').write(s)
