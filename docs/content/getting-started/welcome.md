# EL Library

EL Library (ellib) is the package and library manager for the [El Language](https://el-lang.my.id/). It installs libraries from the official repository or from any GitHub repository, and makes them available to your El programs.

```el
library "dotenv";
library "mysql";
```

## Official and verified libraries

Libraries in this documentation come from the official [El-Library](https://github.com/DelfinIbnKadafi/El-Library) repository. A library is listed here only when its folder contains a valid `library.json` manifest and the files declared in that manifest exist.

This means the catalog is generated from the repository itself — no manual page editing is needed when a library is added.

<div class="notice-card">
  <div class="notice-label">Verified official</div>
  <div class="notice-box">The <strong>verified</strong> badge means the library is published in the official EL Library repository and passed manifest validation (name, version, description, author, and declared files).</div>
</div>

## How it works

When you install a library, ellib reads `library.json` from the library folder, checks that the format is valid, and copies the declared files into your Elvm library directory:

```text
{Elvm Path}/library/{library_name}/
```

When your program uses a library:

```el
library "lib_name";
```

Elvm finds the folder, reads `library.json`, and loads the library files. A library can be:

- **Module** — plain `.ell` source files listed in `files`.
- **Plugin** — native compiled files (`.dll`, `.so`, `.dylib`) listed in `plugins` that add new functions to El, built with [Plugin SDK v2](#content/publishing/plugin-sdk.md) (including `dict` support).

See [library.json](#content/publishing/library-json.md) for the manifest format.