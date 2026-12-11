"""Start a project architect chat or a delegated Codex batch from its checkout."""

import argparse
import os
from pathlib import Path
import tomllib


config_dir = Path(__file__).resolve().parent
profiles = config_dir / "roles"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("role", choices=sorted(p.name.removesuffix(".config.toml")
                                          for p in profiles.glob("*.config.toml")))
parser.add_argument("brief")
args = parser.parse_args()

with (profiles / f"{args.role}.config.toml").open("rb") as stream:
    profile = tomllib.load(stream)

command = ["codex"]
brief = args.brief
if args.role != "architect":
    with (config_dir / "agents" / f"{args.role}.toml").open("rb") as stream:
        agent = tomllib.load(stream)
    command.extend(["exec", "-s", profile.get("sandbox_mode", "workspace-write")])
    brief = agent["developer_instructions"] + "\n" + brief

command.extend(["-C", str(config_dir.parent), "-m", profile["model"],
                "-c", f"model_reasoning_effort={profile['model_reasoning_effort']}",
                "-c", f"model_auto_compact_token_limit={profile['model_auto_compact_token_limit']}",
                "--", brief])
os.execvp("codex", command)
