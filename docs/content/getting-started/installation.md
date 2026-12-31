# Installation

Ellib is included with the Elvm setup. Download Elvm from the [El Language releases](https://github.com/DelfinIbnKadafi/EL-Language).

After installation, the `ellib` command is available in your terminal.

## Check the version

```bash
ellib --version
```

## Install your first library

Install an official library by name:

```bash
ellib install dotenv
```

Then use it in your El program:

```el
library "dotenv";

var str name = env_str("APP_NAME");
print name;
```

## Where libraries are installed

Ellib places libraries inside your Elvm installation:

```text
{Elvm Path}/library/{library_name}/
```

You can inspect installed libraries with:

```bash
ellib list
ellib info dotenv
```