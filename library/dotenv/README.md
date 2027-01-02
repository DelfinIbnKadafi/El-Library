# dotenv

Load values from a `.env` file into an El program. The plugin reads `.env` from
the program's working directory when it loads, and can re-read it with
`env_reload()`. Built with Plugin SDK v2 (`sdk/elplugin.h`).

```env
APP_NAME=MyApplication
DEBUG=true
PORT=8080
```

```el
library "dotenv";

var str name = env_str("APP_NAME");
var bool debug = env_bool("DEBUG");
var int port = env_int("PORT");
var dict all = env_all();
print all["APP_NAME"];
```

## Functions

| Function | Returns | Description |
| --- | --- | --- |
| `env_str(key)` | `str` | String value |
| `env_int(key)` | `int` | Integer value |
| `env_float(key)` | `float` | Floating-point value |
| `env_bool(key)` | `bool` | Boolean value (`true`/`false` or `1`/`0`) |
| `env_reload()` | `bool` | Re-reads `.env`; `false` on a read error |
| `env_all()` | `dict` | All key/value pairs as a dict (SDK v2) |

The four typed getters return `None` when the key is missing or when no `.env`
file is present in the current working directory. A `NONE` key or invalid
numeric/boolean values produce an error. Blank lines and lines beginning with
`#` are ignored; surrounding whitespace and matching single or double quotes
are removed. `.env` is limited to 1 MB and keys/values to 127/511 characters.

## Build

Run `make` in this directory with GCC and Make installed. This builds
`dotenv.dll` on Windows or `dotenv.so` on Linux using the bundled v2
`sdk/elplugin.h`. The repository also includes prebuilt plugins.
