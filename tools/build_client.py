"""Rebuild the checked-in browser bundle from the revision in UPSTREAM.md."""

from pathlib import Path
from shutil import copyfile
from subprocess import run
from sys import argv
from tempfile import TemporaryDirectory

TOOLS = Path(__file__).resolve().parent
WEB = TOOLS.parent / "figure_eight" / "web"


def bundle(work: Path, entry: str) -> None:
    version = run(["esbuild", "--version"], check=True, text=True, capture_output=True).stdout.strip()
    if version != "0.28.2":
        raise SystemExit("Use esbuild 0.28.2 for a reproducible build")
    run([
        "esbuild", entry, "--bundle", "--format=esm", "--platform=browser", "--charset=utf8",
        "--legal-comments=inline", "--outfile=" + str(WEB / "game.js"),
        "--banner:js=/*! Figure Eight by Johannes Rabauer. MIT license in LICENSE.txt. */",
    ], cwd=work, check=True)


def replace(source: str, start: str, end: str, replacement: str = "") -> str:
    """Replace one region before a known marker, failing if the upstream layout changes."""
    first = source.index(start)
    last = source.index(end, first + len(start))
    return source[:first] + replacement + source[last:]


def build(repo: Path, work: Path) -> None:
    public = repo / "public"
    WEB.mkdir(exist_ok=True)
    copyfile(repo / "LICENSE", WEB / "LICENSE.txt")
    for filename in ("icon.svg", "series.css", "style.css"):
        copyfile(public / filename, WEB / filename)
    html = (public / "index.html").read_text()
    html = replace(
        html, '<button id="btnMore"', "</div>",
        '<a class="gs-btn" href="https://github.com/JohannesRabauer/figure-eight" '
        'target="_blank" rel="noopener noreferrer">GitHub</a>',
    )
    html = html.replace("</head>", '<link rel="license" href="LICENSE.txt">\n</head>')
    (WEB / "index.html").write_text(html.replace("js/main.js", "game.js"))

    js = public / "js"
    for module in ("figures", "goals", "i18n", "render", "rules", "storage"):
        copyfile(js / (module + ".js"), work / (module + ".js"))
    series = (js / "series.js").read_text()
    series = replace(series, "export const GAMES", "const RATINGS")
    (work / "series.js").write_text(series.split('/** Opens the shared')[0])
    copyfile(TOOLS / "ice-effects.js", work / "audio.js")
    main = (js / "main.js").read_text().replace(", openMoreGames", "")
    main = replace(main, "on('btnMore'", "on('btnHelp'")
    main = replace(main, "const risk = Math.max", "snd.skate(")
    main = replace(main, " snd.music(", " }")
    (work / "main.js").write_text(main)
    bundle(work, "main.js")


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        build(Path(argv[1]).resolve(), Path(folder))
