import fs from "fs";
import path from "path";
import { execInWorkspace } from "../sandbox/execService.js";
import { syncWorkspaceToDB } from "./syncService.js";

/**
 * Common Python import-name to PyPI package-name mappings.
 */
const IMPORT_TO_PYPI = {
  cv2: "opencv-python-headless",
  PIL: "Pillow",
  sklearn: "scikit-learn",
  skimage: "scikit-image",
  yaml: "PyYAML",
  bs4: "beautifulsoup4",
  dotenv: "python-dotenv",
  fitz: "PyMuPDF",
  wx: "wxPython",
  Crypto: "pycryptodome",
  Cryptodome: "pycryptodomex",
  serial: "pyserial",
  usb: "pyusb",
  magic: "python-magic",
  dateutil: "python-dateutil",
  jwt: "PyJWT",
  OpenSSL: "pyOpenSSL",
  google: "google-genai",
  fastapi: "fastapi",
  uvicorn: "uvicorn[standard]",
  flask_cors: "flask-cors",
  flask_sqlalchemy: "Flask-SQLAlchemy",
  sqlalchemy: "SQLAlchemy",
  pydantic: "pydantic",
  matplotlib: "matplotlib",
  seaborn: "seaborn",
  pandas: "pandas",
  numpy: "numpy",
  scipy: "scipy",
  mahotas: "mahotas",
  joblib: "joblib",
  torch: "torch",
  torchvision: "torchvision",
  transformers: "transformers",
  tensorflow: "tensorflow",
  keras: "keras",
  xgboost: "xgboost",
  lightgbm: "lightgbm",
  pytest: "pytest",
  httpx: "httpx",
  aiohttp: "aiohttp",
  requests: "requests",
  streamlit: "streamlit",
  gradio: "gradio",
  django: "Django",
  celery: "celery",
  redis: "redis",
  pymongo: "pymongo",
  psycopg2: "psycopg2-binary",
  mysql: "mysql-connector-python",
  docx: "python-docx",
  pptx: "python-pptx",
  openpyxl: "openpyxl",
  xlrd: "xlrd",
  tqdm: "tqdm",
  rich: "rich",
  typer: "typer",
  click: "click",
};

/**
 * Common Python standard library modules (never pip-install these).
 */
const STDLIB_MODULES = new Set([
  "abc", "aifc", "argparse", "array", "ast", "asynchat", "asyncio", "asyncore",
  "atexit", "audioop", "base64", "bdb", "binascii", "binhex", "bisect",
  "builtins", "bz2", "calendar", "cgi", "cgitb", "chunk", "cmath", "cmd",
  "code", "codecs", "codeop", "collections", "colorsys", "compileall",
  "concurrent", "configparser", "contextlib", "contextvars", "copy", "copyreg",
  "cProfile", "crypt", "csv", "ctypes", "curses", "dataclasses", "datetime",
  "dbm", "decimal", "difflib", "dis", "distutils", "doctest", "email",
  "encodings", "enum", "errno", "faulthandler", "fcntl", "filecmp", "fileinput",
  "fnmatch", "fractions", "ftplib", "functools", "gc", "getopt", "getpass",
  "gettext", "glob", "graphlib", "grp", "gzip", "hashlib", "heapq", "hmac",
  "html", "http", "imaplib", "imghdr", "imp", "importlib", "inspect", "io",
  "ipaddress", "itertools", "json", "keyword", "lib2to3", "linecache", "locale",
  "logging", "lzma", "mailbox", "mailcap", "marshal", "math", "mimetypes",
  "mmap", "modulefinder", "multiprocessing", "netrc", "nis", "nntplib",
  "numbers", "operator", "optparse", "os", "ossaudiodev", "pathlib", "pdb",
  "pickle", "pickletools", "pipes", "pkgutil", "platform", "plistlib",
  "poplib", "posix", "posixpath", "pprint", "profile", "pstats", "pty", "pwd",
  "py_compile", "pyclbr", "pydoc", "queue", "quopri", "random", "re",
  "readline", "reprlib", "resource", "rlcompleter", "runpy", "sched",
  "secrets", "select", "selectors", "shelve", "shlex", "shutil", "signal",
  "site", "smtpd", "smtplib", "sndhdr", "socket", "socketserver", "spwd",
  "sqlite3", "ssl", "stat", "statistics", "string", "stringprep", "struct",
  "subprocess", "sunau", "symtable", "sys", "sysconfig", "syslog", "tabnanny",
  "tarfile", "telnetlib", "tempfile", "termios", "test", "textwrap", "threading",
  "time", "timeit", "tkinter", "token", "tokenize", "tomllib", "trace",
  "traceback", "tracemalloc", "tty", "turtle", "turtledemo", "types", "typing",
  "unicodedata", "unittest", "urllib", "uu", "uuid", "venv", "warnings",
  "wave", "weakref", "webbrowser", "winreg", "winsound", "wsgiref", "xdrlib",
  "xml", "xmlrpc", "zipapp", "zipfile", "zipimport", "zlib", "zoneinfo",
  "__future__",
]);

const SAFE_PKG_REGEX = /^[a-zA-Z0-9._\-\[\]<>=!~]+$/;

/**
 * Normalize and validate a list or space/comma-separated string of Python package specifiers.
 */
export function sanitizePackageList(input) {
  const rawList = Array.isArray(input)
    ? input
    : String(input || "")
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const valid = [];
  for (const pkg of rawList) {
    if (SAFE_PKG_REGEX.test(pkg) && !pkg.startsWith("-")) {
      valid.push(pkg);
    }
  }
  return [...new Set(valid)];
}

/**
 * Resolve a Python import/module name (e.g. "cv2" or "sklearn.ensemble") to a PyPI package name.
 */
export function resolveModuleToPackage(moduleName) {
  if (!moduleName) return null;
  const topLevel = String(moduleName).split(".")[0].trim();
  if (!topLevel || STDLIB_MODULES.has(topLevel)) return null;
  return IMPORT_TO_PYPI[topLevel] || topLevel;
}

/**
 * Extract missing module names from Python traceback output.
 */
export function extractMissingModulesFromOutput(output) {
  if (!output) return [];
  const matches = new Set();
  const regex = /ModuleNotFoundError:\s+No module named ['"]([^'"]+)['"]/g;
  let m;
  while ((m = regex.exec(output)) !== null) {
    const pkg = resolveModuleToPackage(m[1]);
    if (pkg) matches.add(pkg);
  }
  return [...matches];
}

/**
 * Append installed packages to requirements.txt in the workspace (deduplicated).
 */
export function appendToRequirementsTxt(workspacePath, packages) {
  if (!workspacePath || !packages?.length) return false;
  const reqPath = path.join(workspacePath, "requirements.txt");

  let existingLines = [];
  if (fs.existsSync(reqPath)) {
    try {
      existingLines = fs
        .readFileSync(reqPath, "utf-8")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    } catch {
      existingLines = [];
    }
  }

  const existingBaseNames = new Set(
    existingLines.map((line) => line.split(/[<>=!~\[]/)[0].trim().toLowerCase())
  );

  let changed = false;
  for (const pkg of packages) {
    const baseName = pkg.split(/[<>=!~\[]/)[0].trim().toLowerCase();
    if (!existingBaseNames.has(baseName)) {
      existingLines.push(pkg);
      existingBaseNames.add(baseName);
      changed = true;
    }
  }

  if (changed || !fs.existsSync(reqPath)) {
    fs.writeFileSync(reqPath, existingLines.join("\n") + "\n", "utf-8");
  }
  return changed;
}

/**
 * Scan workspace .py files for third-party imports not yet listed in requirements.txt.
 */
export function detectMissingPythonImports(workspacePath) {
  if (!workspacePath || !fs.existsSync(workspacePath)) return [];

  const entries = fs.readdirSync(workspacePath, { withFileTypes: true });
  const pyFiles = entries.filter((e) => e.isFile() && e.name.endsWith(".py")).map((e) => e.name);
  if (pyFiles.length === 0) return [];

  // Local module names (so `import utils` when `utils.py` exists isn't treated as a PyPI package)
  const localModules = new Set(pyFiles.map((f) => f.replace(/\.py$/, "")));
  for (const e of entries) {
    if (e.isDirectory() && !e.name.startsWith(".")) {
      localModules.add(e.name);
    }
  }

  const reqPath = path.join(workspacePath, "requirements.txt");
  const existingReqs = new Set();
  if (fs.existsSync(reqPath)) {
    try {
      const lines = fs.readFileSync(reqPath, "utf-8").split(/\r?\n/);
      for (const line of lines) {
        const base = line.trim().split(/[<>=!~\[]/)[0].toLowerCase();
        if (base) existingReqs.add(base);
      }
    } catch {}
  }

  const detected = new Set();
  const importRegex = /^\s*(?:import|from)\s+([a-zA-Z_][a-zA-Z0-9_]*)/gm;

  for (const pf of pyFiles.slice(0, 20)) {
    try {
      const content = fs.readFileSync(path.join(workspacePath, pf), "utf-8");
      let m;
      while ((m = importRegex.exec(content)) !== null) {
        const mod = m[1];
        if (localModules.has(mod) || STDLIB_MODULES.has(mod)) continue;
        const pkg = resolveModuleToPackage(mod);
        if (pkg && !existingReqs.has(pkg.split(/[<>=!~\[]/)[0].toLowerCase())) {
          detected.add(pkg);
        }
      }
    } catch {}
  }

  return [...detected];
}

/**
 * Install Python packages inside the workspace's Docker container and persist them to requirements.txt.
 */
export async function installPythonPackages({
  userId,
  workspaceId,
  workspacePath,
  packages,
  saveToRequirements = true,
}) {
  const pkgList = sanitizePackageList(packages);
  if (pkgList.length === 0) {
    throw new Error("No valid Python package names provided");
  }

  const quoted = pkgList.map((p) => `"${p}"`).join(" ");
  const command = `pip3 install --no-cache-dir ${quoted}`;

  const result = await execInWorkspace({
    userId,
    workspaceId,
    workspacePath,
    command,
    skipAutoPip: true,
  });

  if (!result.success) {
    return {
      success: false,
      packages: pkgList,
      output: result.output,
      error: result.error || "pip3 install failed",
    };
  }

  let requirementsUpdated = false;
  if (saveToRequirements && workspacePath) {
    requirementsUpdated = appendToRequirementsTxt(workspacePath, pkgList);
    if (requirementsUpdated && userId && workspaceId) {
      try {
        await syncWorkspaceToDB(userId, workspaceId);
      } catch (err) {
        console.warn("Failed to sync requirements.txt to DB:", err.message);
      }
    }
  }

  return {
    success: true,
    packages: pkgList,
    requirementsUpdated,
    output: result.output,
  };
}
