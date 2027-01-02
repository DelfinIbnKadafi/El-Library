/*
 * dotenv - load environment variables from a .env file into EL (Plugin SDK v2).
 *
 * Functions:
 *   env_str(key):str      string value, or NONE
 *   env_int(key):int      integer value, or NONE
 *   env_float(key):float  floating-point value, or NONE
 *   env_bool(key):bool    true/false or 1/0, or NONE
 *   env_reload():bool     re-read .env, returns false on a read error
 *   env_all():dict        all key/value pairs as a dict (v2)
 *
 * .env is read from the program's working directory on load and on reload.
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <errno.h>
#include <limits.h>
#include <math.h>
#include <stddef.h>
#include "elplugin.h"

#define EL_HAS(api, field) ((api)->size >= offsetof(ELApi, field) + sizeof((api)->field))

#define ENV_MAX_SIZE (1024 * 1024)
#define ENV_INITIAL_VARS 128
#define ENV_KEY_SIZE 128
#define ENV_VALUE_SIZE 512

static const ELApi *api;

typedef struct {
    char key[ENV_KEY_SIZE];
    char value[ENV_VALUE_SIZE];
} EnvEntry;

static EnvEntry *env_entries = NULL;
static int env_count = 0;
static int env_capacity = 0;

static void clear_env(void) {
    free(env_entries);
    env_entries = NULL;
    env_count = 0;
    env_capacity = 0;
}

/* Remove whitespace from both ends. */
static char *trim(char *str) {
    while (isspace((unsigned char)*str)) str++;

    char *end = str + strlen(str);

    while (end > str && isspace((unsigned char)*(end - 1)))
        end--;

    *end = '\0';
    return str;
}

static int add_entry(const char *key, const char *value) {
    if (env_count == env_capacity) {
        int next = env_capacity ? env_capacity * 2 : ENV_INITIAL_VARS;
        EnvEntry *grown = realloc(env_entries, (size_t)next * sizeof(EnvEntry));

        if (!grown)
            return 0;

        env_entries = grown;
        env_capacity = next;
    }

    snprintf(env_entries[env_count].key, ENV_KEY_SIZE, "%s", key);
    snprintf(env_entries[env_count].value, ENV_VALUE_SIZE, "%s", value);
    env_count++;
    return 1;
}

/* Parse the .env file. A missing .env is not fatal: lookups return NONE. */
static int read_env(void) {
    FILE *file = fopen(".env", "rb");
    long size;
    char *contents;
    size_t length;
    char *line;
    int failed;

    if (file == NULL) {
        clear_env();
        return 1;
    }

    if (fseek(file, 0, SEEK_END) != 0 || (size = ftell(file)) < 0 ||
        size > ENV_MAX_SIZE) {
        fprintf(stderr, "[dotenv] cannot read .env (missing or larger than %d bytes)\n",
                ENV_MAX_SIZE);
        fclose(file);
        return 0;
    }

    rewind(file);
    contents = malloc((size_t)size + 1);

    if (contents == NULL) {
        fprintf(stderr, "[dotenv] out of memory reading .env\n");
        fclose(file);
        return 0;
    }

    length = fread(contents, 1, (size_t)size, file);
    failed = ferror(file);
    fclose(file);

    if (failed) {
        fprintf(stderr, "[dotenv] error reading .env\n");
        free(contents);
        return 0;
    }

    contents[length] = '\0';
    clear_env();
    line = contents;

    while (*line) {
        char *next = strchr(line, '\n');

        if (next != NULL)
            *next = '\0';

        char *current = trim(line);

        /* Skip empty lines and comments. */
        if (*current && *current != '#') {
            char *separator = strchr(current, '=');

            if (separator != NULL) {
                char *key;
                char *value;
                size_t value_len;

                *separator = '\0';
                key = trim(current);
                value = trim(separator + 1);
                value_len = strlen(value);

                /* Remove surrounding quotes. */
                if (value_len >= 2 &&
                    ((value[0] == '"' && value[value_len - 1] == '"') ||
                     (value[0] == '\'' && value[value_len - 1] == '\''))) {
                    value[value_len - 1] = '\0';
                    value++;
                }

                if (*key && strlen(key) < ENV_KEY_SIZE &&
                    strlen(value) < ENV_VALUE_SIZE) {
                    if (!add_entry(key, value)) {
                        fprintf(stderr, "[dotenv] out of memory storing .env\n");
                        free(contents);
                        clear_env();
                        return 0;
                    }
                }
            }
        }

        if (next == NULL) break;
        line = next + 1;
    }

    free(contents);
    return 1;
}

/* Find environment variable. */
static const char *find_env(const char *key) {
    for (int i = 0; i < env_count; i++) {
        if (strcmp(env_entries[i].key, key) == 0)
            return env_entries[i].value;
    }

    return NULL;
}

/* Reject a NONE key instead of looking up "". */
static const char *env_key(ELCall *call, const char *function) {
    if (api->IsNone(call, 0)) {
        api->Error(call, "%s: the key is NONE", function);
        return NULL;
    }

    return api->GetStr(call, 0);
}

/* Validate integer. */
static int parse_int(const char *value, long long *result) {
    char *endptr;

    errno = 0;
    long long number = strtoll(value, &endptr, 10);

    if (value == endptr || *trim(endptr) != '\0' || errno == ERANGE)
        return 0;

    if (number < INT_MIN || number > INT_MAX)
        return 0;

    *result = number;
    return 1;
}

/* Validate float. */
static int parse_float(const char *value, double *result) {
    char *endptr;

    errno = 0;
    double number = strtod(value, &endptr);

    if (value == endptr || *trim(endptr) != '\0' ||
        errno == ERANGE || !isfinite(number))
        return 0;

    *result = number;
    return 1;
}

/* env_int(key):int */
static void get_env_int(ELCall *call) {
    const char *key = env_key(call, "env_int");
    const char *value;

    if (!key)
        return;

    value = find_env(key);

    if (value == NULL) {
        api->ReturnNone(call);
        return;
    }

    long long number;

    if (!parse_int(value, &number)) {
        api->Error(call, "Invalid integer value for environment key '%s'", key);
        return;
    }

    api->ReturnInt(call, number);
}

/* env_float(key):float */
static void get_env_float(ELCall *call) {
    const char *key = env_key(call, "env_float");
    const char *value;

    if (!key)
        return;

    value = find_env(key);

    if (value == NULL) {
        api->ReturnNone(call);
        return;
    }

    double number;

    if (!parse_float(value, &number)) {
        api->Error(call, "Invalid float value for environment key '%s'", key);
        return;
    }

    api->ReturnFloat(call, number);
}

/* env_bool(key):bool */
static void get_env_bool(ELCall *call) {
    const char *key = env_key(call, "env_bool");
    const char *value;

    if (!key)
        return;

    value = find_env(key);

    if (value == NULL) {
        api->ReturnNone(call);
        return;
    }

    if (strcmp(value, "true") == 0 || strcmp(value, "1") == 0) {
        api->ReturnBool(call, 1);
    } else if (strcmp(value, "false") == 0 || strcmp(value, "0") == 0) {
        api->ReturnBool(call, 0);
    } else {
        api->Error(call, "Invalid boolean value for environment key '%s'", key);
    }
}

/* env_str(key):str */
static void get_env_str(ELCall *call) {
    const char *key = env_key(call, "env_str");
    const char *value;

    if (!key)
        return;

    value = find_env(key);

    if (value == NULL)
        api->ReturnNone(call);
    else
        api->ReturnStr(call, value);
}

/* env_reload():bool */
static void native_env_reload(ELCall *call) {
    api->ReturnBool(call, read_env());
}

/* env_all():dict - v2 */
static void native_env_all(ELCall *call) {
    if (!EL_HAS(api, DictNew) || !EL_HAS(api, DictSetStr) ||
        !EL_HAS(api, ReturnDict) || !EL_HAS(api, DictFree)) {
        api->Error(call, "env_all: needs plugin API v2 dict support");
        return;
    }

    ELDict *dict = api->DictNew();

    if (dict == NULL) {
        api->Error(call, "env_all: out of memory");
        return;
    }

    for (int i = 0; i < env_count; i++)
        api->DictSetStr(dict, env_entries[i].key, env_entries[i].value);

    api->ReturnDict(call, dict);
    api->DictFree(dict);
}

/* Plugin API version. */
EL_EXPORT int elp_Supports(void) {
    return EL_PLUGIN_API_VERSION;
}

/* Load plugin. */
EL_EXPORT int elp_Load(const ELApi *a) {
    if (a == NULL) return 1;
    if (a->version < 1 || a->version > EL_PLUGIN_API_VERSION) return 1;

    api = a;

    if (!read_env())
        return 1;

    if (!api->Register("env_int(str):int", get_env_int)) return 1;
    if (!api->Register("env_float(str):float", get_env_float)) return 1;
    if (!api->Register("env_bool(str):bool", get_env_bool)) return 1;
    if (!api->Register("env_str(str):str", get_env_str)) return 1;
    if (!api->Register("env_reload():bool", native_env_reload)) return 1;

    if (EL_HAS(api, DictNew) && EL_HAS(api, DictSetStr) &&
        EL_HAS(api, ReturnDict) && EL_HAS(api, DictFree)) {
        if (!api->Register("env_all():dict", native_env_all)) return 1;
    }

    return 0;
}

/* Unload plugin. */
EL_EXPORT void elp_Unload(void) {
    clear_env();
    api = NULL;
}
