---
title: Writing and reading knowledge-base notes
created: 2026-11-11
updated: 2026-12-07
tags: [knowledge-base, process]
status: draft
---

# Writing and reading knowledge-base notes

Start from the template for the note type. Register it in the main index or the relevant area overview. Keep conclusions, preserve decision history and link to the note that owns the current guidance.

## Layout

```
knowledge base/
├── INDEX.md          # map of the notes (start here)
├── gotchas.md        # Foundry behavior shared by systems and modules
├── architecture/    # dependency map, responsibilities and implementation index
├── principles/       # accepted project principles, indexed in _overview.md
├── topics/<area>/    # how an area is shaped and why: _overview.md + one note per subject
├── how-to/           # procedures someone will repeat
├── reference/        # lookup material: paths, ids, specs, conventions, rule extracts
├── decisions/        # YYYY-MM-DD-short-title.md, never rewritten
├── features/         # one record per feature built
├── bugs/             # open bug reports: <short-title>.md
│   └── fixed/        # fixed, wontfix and outdated reports; not indexed, found by search
├── archive/<area>/   # retired material for historical lookup
└── templates/        # starter files for each note type
```

There is no `inbox/`: file a note where it belongs. An area that retires moves whole to `archive/<area>/`, created then.

## Rules

- **One idea per file**, lowercase-kebab-case names; decisions start with their date. **Start from the template for the note type** and fill in its frontmatter.
- **Conclusions, not transcripts.** Link to code rather than paraphrasing it; write what a newcomer couldn't learn from five minutes with the code: why it's shaped this way, what depends on it, what is half-finished.
- **Links** use Markdown with a descriptive label and a path relative to the file containing the link. From `INDEX.md`, use `[Write notes](how-to/write-notes.md)`. From a topic subfolder, use `[Write notes](../../how-to/write-notes.md)`. Keep the `.md` extension and any section fragment.
- **Size:** topic notes under ~60 lines. When an area outgrows one file it becomes `topics/<area>/` with an `_overview.md` that links the rest. Reference notes may be longer.
- **Register every note**, alphabetically within its section. Use `INDEX.md` entries of the form `- [Title](path.md): summary. Read when: …`. Register each topic subfolder's notes in its own `_overview.md`, architecture notes in the [architecture overview](../architecture/_overview.md), and principles in the [principles overview](../principles/_overview.md). Keep gotchas alphabetical within their headings.
- **Update, don't duplicate.** Edit the existing note and change `updated`. `verified:` changes only after a real check against the code.
- **Example.** Record a shared interface in [Component boundaries](../architecture/component-boundaries.md), its rationale in the decision record and a test outcome in the feature record. Link the records so each fact has one owner.
- **Never delete a note.** Set `status: outdated` and link the replacement, or move a retired area to `archive/<area>/`.
- **Decisions are replaced by a new record.** Preserve the original reasoning. Change the earlier record’s frontmatter when a later decision replaces it. Fixing a typo or a broken link is fine. Link the successor from the index and describe the scope of any partial replacement.
- **No secrets** (passwords, keys, tokens, personal IDs) or content the project lacks permission to distribute. Installed files may be served to clients.
- **Ask before** large restructures (moving or renaming many files).

## Decision records

Use [the decision template](../templates/decision.md) for choices evidenced in discussion, code, docs or git history. Keep the date and status in YAML frontmatter with `title` and `tags`. Write `Context`, `Decision`, `Alternatives` and `Consequences` as headings. Record what the evidence supports and mark missing evidence `TODO: unknown`.

- Use `proposed` while the choice is open and `accepted` once it is adopted.
- For a full replacement, set `status: replaced` and `replaced_by: "YYYY-MM-DD-new-record.md"`. The value is the file path relative to the earlier decision.
- For a partial replacement, set `status: replaced in part` and add `replaced_by` and `replaced_part`. Describe exactly which part changed.
- In the index, link the replacement, say what changed for a partial replacement and mark fully replaced records for historical reading.

## When to write what

- **Principle.** Use the [principle template](../templates/principle.md) for a standing project rule the user has accepted. Give it one file with its scope, observable checks and sources. Link to it from workflows and architecture notes wherever it governs a step. Keep procedural steps, implementation evidence and dated reasoning in their owning notes.
- **Gotcha.** Record a recurring trap as one bullet with its symptom, a practical check and a link to the local evidence. Use [Shared Foundry gotchas](../gotchas.md) for behavior common to systems and modules. For package-specific findings, use the gotchas page in the installed package guide or the existing project topic that owns the behavior.
- **Decision:** you chose between real alternatives → `decisions/` from [the decision template](../templates/decision.md).
- **Feature:** behaviour added (not a one-line tweak) → `features/` from [the feature template](../templates/feature.md): the request in **Request**, the user's choices in **Decided**, what was built in **Behaviour**, what it deliberately doesn't do in **Out of scope**, then **Implementation** with "Checked in Foundry: yes / no" (passing tests don't show that anyone saw it work) and `status: done`.
- **Bug:** found → `bugs/` from [the bug template](../templates/bug.md), listed under *Open bugs* in the index. Fixing it starts with a failing test ([commit-and-test](commit-and-test.md)); in the same commit, record what didn't work under **Tried and failed**, complete **Fix** (cause, commit, test added), set `status: fixed`, move the file to `bugs/fixed/`, remove its index entry, and record any recurring lesson using the gotcha guidance above.
- **How-to** ([template](../templates/how-to.md)): a procedure someone will repeat, where a command line is not enough (several steps, an order that matters, a way to break something). Link it from the matching line in the entry files' Commands. A procedure you haven't seen work is marked `TODO: unverified`.
- **Reference** ([template](../templates/reference.md)): lookup material that would bloat a topic note: paths, ids, formats, naming and text conventions, rule extracts, external limits.
- **Topic** ([template](../templates/topic.md)): how an area is shaped and why, what depends on it, what is half-finished.

## How to read

- Read only the notes the task needs, starting at `INDEX.md` and an area's `_overview.md`.
- Search before concluding that something isn't recorded: `rg -n -i "keyword" "knowledge base/"` (this covers `bugs/fixed/` and `archive/`).
- Trust the note with the newer date, and tell the user when two notes contradict each other.
- Read `outdated` and `replaced` records for history. For `replaced in part`, use the successor for the affected part.
- A note describes the state on its date: check a path, branch, version or setting before relying on it.

## Check it worked

Run this check from the receiving project root with Python 3. It checks relative Markdown targets, index coverage, required note templates and decision structure. Fenced examples and inline code are skipped. For a changed section link, also follow it from the installed entry point and confirm it reaches the intended heading.

```bash
python3 - <<'CHECK'
from datetime import date
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

vault = Path("knowledge base").resolve()
repo = vault.parent
notes = set(vault.rglob("*.md"))
entry_files = ("AGENTS.md", "CODEX.md")
templates = {"topic.md", "how-to.md", "reference.md", "feature.md", "decision.md", "bug.md", "principle.md"}
decision_headings = ["Context", "Decision", "Alternatives", "Consequences"]
indexed = set()
errors = []

def prose(document, first_line):
    document = re.sub(r"<!--.*?(?:-->|\Z)", lambda comment: "\n" * comment[0].count("\n"), document, flags=re.S)
    fence = None
    for number, line in enumerate(document.splitlines(), first_line):
        marker = re.match(r"^ {0,3}(`{3,}|~{3,})(.*)$", line)
        if marker:
            ticks, tail = marker.groups()
            if fence is None:
                fence = ticks
            elif ticks.startswith(fence) and not tail.strip():
                fence = None
            continue
        if fence is None:
            yield number, re.sub(r"(?<![\\`])(`+)(?!`).*?(?<!`)\1(?!`)", "", line)

for src in sorted(notes | {repo / name for name in entry_files}):
    body = src.read_text()
    location = src.relative_to(repo)
    if body.startswith("---\n"):
        _, header, body = body.split("---\n", 2)
    else:
        header = ""
    first_line = header.count("\n") + 3 if header else 1
    lines = list(prose(body, first_line))
    indexing = src == vault / "INDEX.md" or src.name == "_overview.md"
    for number, line in lines:
        for raw in re.findall(r"\]\((<[^>]+>|[^()\s]+)\)", line):
            url = urlsplit(raw.strip("<>"))
            if url.scheme or url.netloc or not url.path.endswith(".md"):
                continue
            target = (src.parent / unquote(url.path)).resolve()
            if url.path.startswith("/") or not target.is_file():
                errors.append(f"{location}:{number}: invalid Markdown target {raw}")
            elif indexing:
                indexed.add(target)
        if re.search(r"(?<!\\)\[\[(?!\s*\d+d\d)[^\[\]]+\]\]", line):
            errors.append(f"{location}:{number}: use a relative Markdown link")

    if src.parent.name != "decisions":
        continue
    metadata = re.findall(r"^([a-z_]+):[ \t]*([^\n]*)$", header, flags=re.M)
    fields = {key: value.strip().strip("\"'") for key, value in metadata}
    if len(metadata) != len(fields) or not all(fields.get(key) for key in ("title", "date", "status", "tags")):
        errors.append(f"{location}: missing or duplicate decision fields")
    try:
        decision_date = date.fromisoformat(fields.get("date", "")).isoformat()
    except ValueError:
        decision_date = ""
    if not decision_date or not src.name.startswith(f"{decision_date}-"):
        errors.append(f"{location}: decision date must match the filename")
    status = fields.get("status", "")
    replacement = fields.get("replaced_by", "")
    scope = fields.get("replaced_part", "")
    if status not in {"proposed", "accepted", "replaced", "replaced in part"}:
        errors.append(f"{location}: invalid decision status {status}")
    if status.startswith("replaced"):
        target = (src.parent / replacement).resolve()
        if Path(replacement).is_absolute() or target not in notes or target.parent.name != "decisions":
            errors.append(f"{location}: invalid replaced_by path {replacement!r}")
    elif replacement:
        errors.append(f"{location}: replaced_by needs a replacement status")
    if bool(scope) != (status == "replaced in part"):
        errors.append(f"{location}: replaced_part must describe a partial replacement")
    headings = [line[3:] for _, line in lines if line.startswith("## ") and line[3:] in decision_headings]
    if headings != decision_headings:
        errors.append(f"{location}: expected {decision_headings}")
    if any(re.match(r"^(Date|Status):", line) for _, line in lines):
        errors.append(f"{location}: decision date and status belong in frontmatter")

for note in sorted(notes - indexed - {vault / "INDEX.md"}):
    parts = note.relative_to(vault).parts
    if parts[0] not in {"templates", "archive"} and parts[:2] != ("bugs", "fixed"):
        errors.append(f"Missing index entry: {note.relative_to(vault)}")
for name in sorted(templates):
    if not (vault / "templates" / name).is_file():
        errors.append(f"Missing note template: {name}")
if errors:
    raise SystemExit("\n".join(errors))
CHECK
```

## Related

- [commit-and-test](commit-and-test.md)
