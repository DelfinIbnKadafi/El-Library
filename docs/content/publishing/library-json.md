# library.json

Every library needs a `library.json` manifest. Ellib reads this file to validate and install the library, and Elvm reads it to load the library.

## Module library

A module library contains El source files.

```json
{
  "name": "sum",
  "description": "Sum function.",
  "version": "1.0.0",
  "author": "Delfin Ibn Kadafi",
  "files": ["sum.ell"]
}
```

## Plugin library

A plugin library contains native compiled files that add functions to El. List one file per supported system.

```json
{
  "name": "hashing",
  "description": "Hash functions: djb2, FNV-1a, CRC-32 and SHA-256.",
  "version": "1.0.0",
  "author": "Delfin Ibn Kadafi",
  "plugins": ["hashing.so", "hashing.dll"]
}
```

`files` can be left out when a library is only a plugin. Ellib installs only the plugin file for your system, and Elvm loads it when the program uses `library`.

## Fields

| Field | Required | Description |
| --- | --- | --- |
| `name` | Yes | Library name. Must match the folder name in the official repository. |
| `description` | Yes | Short description of what the library does. |
| `version` | Yes | Library version (for example `1.0.0`). |
| `author` | Yes | Author name. |
| `files` | Yes* | El source files (`.ell`) to install. |
| `plugins` | Yes* | Native plugin files (`.dll`, `.so`, `.dylib`) to install. |

\* At least one of `files` or `plugins` must be present.

## Validation

The official docs catalog and repository checks expect:

- `library.json` is valid JSON.
- Required fields are present and non-empty.
- `name` matches the library folder name.
- Every file listed in `files` or `plugins` exists in the library folder.

## Plugin notes

A plugin is native code that runs with the user's permissions. Build the plugin for each system you list and commit the result. The plugin SDK header is `sdk/elplugin.h`. For the full guide, see the [El Language plugin docs](https://el-lang.my.id/).