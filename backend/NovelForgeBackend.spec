# -*- mode: python ; coding: utf-8 -*-

from pathlib import Path

from PyInstaller.utils.hooks import collect_submodules, copy_metadata


SPEC_DIR = Path(globals().get("SPECPATH", Path.cwd()))
BACKEND_DIR = SPEC_DIR if (SPEC_DIR / "run_backend.py").exists() else Path.cwd() / "backend"


def collect_runtime_files(relative_dir: str) -> list[tuple[str, str]]:
    source_dir = BACKEND_DIR / relative_dir
    if not source_dir.exists():
        return []

    collected: list[tuple[str, str]] = []
    for file_path in source_dir.rglob("*"):
        if file_path.is_file():
            collected.append((str(file_path), str(file_path.parent.relative_to(BACKEND_DIR))))
    return collected


datas = [(str(BACKEND_DIR / "alembic.ini"), ".")]
datas += collect_runtime_files("app/bootstrap/knowledge")
datas += collect_runtime_files("app/bootstrap/prompts")
datas += collect_runtime_files("app/bootstrap/workflows")

for package_name in [
    "langchain",
    "langchain_core",
    "langchain_openai",
    "langchain_google_genai",
    "langchain_anthropic"
]:
    datas += copy_metadata(package_name)

hiddenimports = collect_submodules("app")


a = Analysis(
    [str(BACKEND_DIR / "run_backend.py")],
    pathex=[str(BACKEND_DIR)],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="NovelForgeBackend",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
    disable_windowed_traceback=False,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=False,
    name="NovelForgeBackend",
)
