import { execFileSync } from "node:child_process";

// Built from fragments so the guard script itself can live in the public tree
// without containing the provider-specific string it is looking for.
const PROVIDER = ["coin", "keeper"].join("");
const FORBIDDEN = new RegExp(PROVIDER, "i");
const SECRET_FILE = /(^|\/)\.env(?:\..+)?$/;
const ALLOWED_ENV_EXAMPLE = /(^|\/)\.env\.example$/;
const BINARY_FILE = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|otf|mp4|zip|gz|br)$/i;

const pathPattern = (source) => new RegExp(source.replace(/%P%/g, PROVIDER), "i");

// The public tree allows no provider-specific tokens anywhere.
const PRIVATE_PATHS = [];
void pathPattern;

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function trackedFiles(ref) {
  return git(["ls-tree", "-r", "--name-only", ref]).split("\n").filter(Boolean);
}

function isSkippable(path) {
  return BINARY_FILE.test(path) || (SECRET_FILE.test(path) && !ALLOWED_ENV_EXAMPLE.test(path));
}

function findInLine(line, path, lineNumber, violations) {
  if (FORBIDDEN.test(line)) {
    violations.push(`${path}:${lineNumber}: provider-specific token`);
  }
}

function scanTree(ref, violations) {
  for (const path of trackedFiles(ref)) {
    if (isSkippable(path)) {
      continue;
    }
    let content;
    try {
      content = git(["show", `${ref}:${path}`]);
    } catch {
      continue;
    }
    content.split("\n").forEach((line, index) => {
      findInLine(line, path, index + 1, violations);
    });
  }
}

function knownPrivateFiles() {
  let output = "";
  try {
    output = git(["grep", "-il", "-e", PROVIDER, "HEAD", "--", "."]);
  } catch {
    return new Set();
  }
  return new Set(
    output
      .split("\n")
      .filter(Boolean)
      .map((line) => line.replace(/^HEAD:/, "")),
  );
}

function isPrivatePath(path, knownPrivate) {
  return PRIVATE_PATHS.some((pattern) => pattern.test(path)) || knownPrivate.has(path);
}

function scanStaged(violations) {
  const paths = git(["diff", "--cached", "--name-only", "--diff-filter=ACM"])
    .split("\n")
    .filter(Boolean)
    .filter((path) => !isSkippable(path));
  if (paths.length === 0) {
    return;
  }

  const knownPrivate = knownPrivateFiles();
  const diff = git(["diff", "--cached", "--unified=0", "--", ...paths]);
  let currentPath = "";
  let lineNumber = 0;
  for (const line of diff.split("\n")) {
    const header = line.match(/^\+\+\+ b\/(.*)$/);
    if (header) {
      currentPath = header[1];
      continue;
    }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      lineNumber = Number(hunk[1]) - 1;
      continue;
    }
    if (!line.startsWith("+") || line.startsWith("+++")) {
      continue;
    }
    lineNumber += 1;
    if (!isPrivatePath(currentPath, knownPrivate)) {
      findInLine(line, currentPath, lineNumber, violations);
    }
  }
}

function parseArgs(argv) {
  let staged = false;
  let ref = "HEAD";
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--staged") {
      staged = true;
    } else if (arg === "--ref" && argv[index + 1]) {
      ref = argv[index + 1];
      index += 1;
    } else if (arg === "--help") {
      console.log("Usage: check-public-surface.mjs [--staged | --ref <git-ref>]");
      process.exit(0);
    }
  }
  return { staged, ref };
}

const { staged, ref } = parseArgs(process.argv.slice(2));
const violations = [];
if (staged) {
  scanStaged(violations);
} else {
  scanTree(ref, violations);
}

if (violations.length > 0) {
  console.error(`Public-surface guard: ${violations.length} provider-specific reference(s) found.`);
  for (const violation of violations.slice(0, 50)) {
    console.error(`  ${violation}`);
  }
  if (violations.length > 50) {
    console.error(`  ... and ${violations.length - 50} more`);
  }
  process.exit(1);
}

console.log(staged ? "Public-surface guard: staged changes clean." : `Public-surface guard: ${ref} clean.`);
