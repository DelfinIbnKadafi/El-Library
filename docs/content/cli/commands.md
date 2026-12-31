# CLI Commands

Ellib manages libraries for the El Language.

## Install

Install an official library from the [El-Library](https://github.com/DelfinIbnKadafi/El-Library) repository. Official packages are located at `library/<library_name>/library.json`.

```bash
ellib install lib_name
```

If the library is already installed, ellib asks whether to install it again.

### Install from GitHub

Install a library from another GitHub repository:

```bash
ellib install -g username/repository_name
```

### Native plugin confirmation

If a library contains native plugins, ellib lists them and asks for confirmation before installing, because a plugin is a program that runs with your permissions.

To skip the confirmation prompt:

```bash
ellib install mysql -y
```

## Reinstall

Reinstall an installed official library directly:

```bash
ellib reinstall lib_name
```

## Uninstall

Remove an installed library:

```bash
ellib uninstall lib_name
```

## List

Show installed libraries:

```bash
ellib list
```

## Info

Show details about a library:

```bash
ellib info lib_name
```

## Version

Show the ellib version:

```bash
ellib --version
```