# Plugin SDK v2

Official libraries in El-Library build their native plugins against **Plugin SDK v2** (`EL_PLUGIN_API_VERSION 2`). The header is [`sdk/elplugin.h`](https://github.com/DelfinIbnKadafi/El-Library/blob/main/sdk/elplugin.h), and the full ABI reference is [`plugin-sdk.md`](https://github.com/DelfinIbnKadafi/El-Library/blob/main/plugin-sdk.md).

SDK v2 is append-only: v1 fields keep their position and meaning, so `elvm` accepts plugins whose `elp_Supports()` returns `1` or `2`. New plugins should declare version `2` and use the v2 features.

## Entry points

```c
EL_EXPORT int  elp_Supports(void);          // return EL_PLUGIN_API_VERSION (2)
EL_EXPORT int  elp_Load(const ELApi* api);  // register natives, 0 = ok
EL_EXPORT void elp_Unload(void);            // optional: called when elvm exits
```

`elp_Load` runs while the `library` statement is compiled; open connections or long-lived resources lazily on the first native call instead.

## What is new in v2

- `dict` is a native argument and return type: `"make_user(str, int):dict"`, `"bump_age(dict):dict"`.
- `ELType` (`EL_TYPE_NONE/INT/FLOAT/BOOL/STR/DICT`) and `api->ArgType(call, i)` to inspect arguments.
- `api->GetDict(call, i)` and `api->ReturnDict(call, value)`.
- Dict helpers: `DictNew`, `DictClone`, `DictFree`, `DictLen`, `DictHasKey`, `DictKeyAt`, `DictGetType`, `DictGetInt/Float/Bool/Str/Dict`, `DictSetInt/Float/Bool/Str/None/Dict`, `DictRemove`, `DictClear`.
- Parameter counts are no longer capped at 16; practical limits depend on memory and runtime resources.

## Checking API fields

`ELApi` has a `size` field. Before using a v2 field, verify that the running `elvm` provides it:

```c
#include <stddef.h>
#define EL_HAS(api, field) ((api)->size >= offsetof(ELApi, field) + sizeof((api)->field))

if (EL_HAS(api, DictNew)) {
    /* v2 dict functions are available */
}
```

## Dict ownership

| Source | Owner | Lifetime |
| --- | --- | --- |
| `GetDict(call, i)` / `DictGetDict(d, key)` | VM (borrowed) | Current native call, or until `d` is modified/freed |
| `DictNew()` / `DictClone(d)` | Plugin | Until `DictFree(d)` |
| `ReturnDict(call, d)` | Copied by El | Plugin keeps ownership and may free `d` after returning |

Do not free borrowed handles. `DictKeyAt` returns keys in insertion order.

## Building

Each library includes its own `sdk/elplugin.h` and `Makefile`:

```bash
# Linux
gcc -shared -fPIC -O2 -Isdk src/myplugin.c -o myplugin.so

# Windows (MinGW)
gcc -shared -O2 -Isdk src/myplugin.c -o myplugin.dll
```

Commit the built binaries listed in `library.json` (`plugins`). See [library.json](#content/publishing/library-json.md), [Publish a Library](#content/publishing/publish.md), and the [El Language writing-a-plugin guide](https://el-lang.my.id/) for more.
