# Publish a Library

Official libraries are published in the [El-Library](https://github.com/DelfinIbnKadafi/El-Library) repository.

## Steps

1. Fork the [El-Library repository](https://github.com/DelfinIbnKadafi/El-Library).
2. Create a folder inside `library/` with your library name.
3. Add a valid `library.json` manifest.
4. Add the library files declared in the manifest (`.ell` files and/or plugin binaries).
5. Add a `README.md` with usage documentation (recommended).
6. Open a pull request.

## Example layout

```text
library/
  mylib/
    library.json
    README.md
    mylib.ell
```

For a plugin library:

```text
library/
  myplugin/
    library.json
    README.md
    myplugin.dll
    myplugin.so
    src/
      myplugin.c
    sdk/
      elplugin.h
```

## Checklist

Before opening a pull request, make sure:

- The folder name matches `name` in `library.json`.
- `name`, `description`, `version`, and `author` are filled in.
- `files` or `plugins` lists real files that exist in the folder.
- Plugin libraries include binaries for the systems you support.
- The README explains how to use the library.

## After merge

The docs site reads the `library/` folder directly from the GitHub repository. When a new library is merged (with a valid `library.json`), it appears on the docs site automatically — no build step or manual page edit needed.

On the site, the catalog checks each folder's `library.json` and shows only libraries that pass validation (required fields, matching folder name, and `files` or `plugins` present). The library page also loads the library's README documentation from GitHub when available.