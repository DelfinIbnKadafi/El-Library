/*
 * hashing - official example plugin for EL (Plugin SDK v2).
 *
 * Adds hash functions to EL:
 *
 *   hash_djb2(str):int      djb2 hash (32 bit)
 *   hash_fnv1a(str):int     FNV-1a hash (32 bit)
 *   hash_crc32(str):int     CRC-32 (same value zlib and PNG use)
 *   sha256(str):str         SHA-256 as 64 lowercase hex characters
 *   sha256_file(str):str    SHA-256 of the contents of a file
 *   hash_info(str):dict     all four hashes together in a dict (v2)
 *
 * An EL int is a signed 32 bit number, so the three 32 bit hashes are given
 * as the same 32 bits read as signed: a hash above 2147483647 shows up as a
 * negative number (hash - 4294967296). Use sha256 for a text digest.
 *
 * Build (see the Makefile next to this file):
 *   Linux:   make
 *   Windows: make
 */

#include <errno.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include "elplugin.h"

#define EL_HAS(api, field) ((api)->size >= offsetof(ELApi, field) + sizeof((api)->field))

static const ELApi *api;

/* ---- djb2, FNV-1a, CRC-32 ---- */

static uint32_t djb2_hash(const unsigned char *s)
{
    uint32_t hash = 5381;

    while (*s)
        hash = hash * 33 + *s++;

    return hash;
}

static uint32_t fnv1a_hash(const unsigned char *s)
{
    uint32_t hash = 2166136261u;

    while (*s) {
        hash ^= *s++;
        hash *= 16777619u;
    }

    return hash;
}

static uint32_t crc32_hash(const unsigned char *s)
{
    uint32_t crc = 0xFFFFFFFFu;

    while (*s) {
        crc ^= *s++;

        for (int bit = 0; bit < 8; bit++)
            crc = (crc >> 1) ^ (0xEDB88320u & (0u - (crc & 1u)));
    }

    return crc ^ 0xFFFFFFFFu;
}

static void native_djb2(ELCall *call)
{
    const unsigned char *s = (const unsigned char *)api->GetStr(call, 0);

    api->ReturnInt(call, (int32_t)djb2_hash(s));
}

static void native_fnv1a(ELCall *call)
{
    const unsigned char *s = (const unsigned char *)api->GetStr(call, 0);

    api->ReturnInt(call, (int32_t)fnv1a_hash(s));
}

static void native_crc32(ELCall *call)
{
    const unsigned char *s = (const unsigned char *)api->GetStr(call, 0);

    api->ReturnInt(call, (int32_t)crc32_hash(s));
}

/* ---- SHA-256 (streaming) ---- */

static const uint32_t K[64] = {
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
};

#define ROTR(x, n) (((x) >> (n)) | ((x) << (32 - (n))))

typedef struct {
    uint32_t state[8];
    uint64_t bits;
    unsigned char buffer[64];
    size_t length;
} Sha256;

static void sha256_block(uint32_t state[8], const unsigned char block[64])
{
    uint32_t w[64];

    for (int i = 0; i < 16; i++) {
        w[i] = ((uint32_t)block[i * 4] << 24) |
               ((uint32_t)block[i * 4 + 1] << 16) |
               ((uint32_t)block[i * 4 + 2] << 8) |
               (uint32_t)block[i * 4 + 3];
    }

    for (int i = 16; i < 64; i++) {
        uint32_t s0 = ROTR(w[i - 15], 7) ^ ROTR(w[i - 15], 18) ^ (w[i - 15] >> 3);
        uint32_t s1 = ROTR(w[i - 2], 17) ^ ROTR(w[i - 2], 19) ^ (w[i - 2] >> 10);

        w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }

    uint32_t a = state[0], b = state[1], c = state[2], d = state[3];
    uint32_t e = state[4], f = state[5], g = state[6], h = state[7];

    for (int i = 0; i < 64; i++) {
        uint32_t s1 = ROTR(e, 6) ^ ROTR(e, 11) ^ ROTR(e, 25);
        uint32_t ch = (e & f) ^ (~e & g);
        uint32_t t1 = h + s1 + ch + K[i] + w[i];
        uint32_t s0 = ROTR(a, 2) ^ ROTR(a, 13) ^ ROTR(a, 22);
        uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
        uint32_t t2 = s0 + maj;

        h = g; g = f; f = e; e = d + t1;
        d = c; c = b; b = a; a = t1 + t2;
    }

    state[0] += a; state[1] += b; state[2] += c; state[3] += d;
    state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

static void sha256_init(Sha256 *ctx)
{
    ctx->state[0] = 0x6a09e667; ctx->state[1] = 0xbb67ae85;
    ctx->state[2] = 0x3c6ef372; ctx->state[3] = 0xa54ff53a;
    ctx->state[4] = 0x510e527f; ctx->state[5] = 0x9b05688c;
    ctx->state[6] = 0x1f83d9ab; ctx->state[7] = 0x5be0cd19;
    ctx->bits = 0;
    ctx->length = 0;
}

static void sha256_update(Sha256 *ctx, const unsigned char *data, size_t length)
{
    ctx->bits += (uint64_t)length * 8;

    if (ctx->length) {
        size_t take = 64 - ctx->length;

        if (take > length)
            take = length;

        memcpy(ctx->buffer + ctx->length, data, take);
        ctx->length += take;
        data += take;
        length -= take;

        if (ctx->length == 64) {
            sha256_block(ctx->state, ctx->buffer);
            ctx->length = 0;
        }
    }

    while (length >= 64) {
        sha256_block(ctx->state, data);
        data += 64;
        length -= 64;
    }

    if (length) {
        memcpy(ctx->buffer, data, length);
        ctx->length = length;
    }
}

static void sha256_final(Sha256 *ctx, char hex[65])
{
    uint64_t total_bits = ctx->bits;
    unsigned char pad = 0x80;
    unsigned char zero = 0;
    unsigned char length_bytes[8];

    sha256_update(ctx, &pad, 1);

    while (ctx->length != 56)
        sha256_update(ctx, &zero, 1);

    for (int i = 0; i < 8; i++)
        length_bytes[i] = (unsigned char)(total_bits >> (56 - 8 * i));

    sha256_update(ctx, length_bytes, 8);

    for (int i = 0; i < 8; i++)
        snprintf(hex + i * 8, 9, "%08x", (unsigned int)ctx->state[i]);
}

static void sha256_text(const char *text, char hex[65])
{
    Sha256 ctx;

    sha256_init(&ctx);
    sha256_update(&ctx, (const unsigned char *)text, strlen(text));
    sha256_final(&ctx, hex);
}

/* sha256(str):str */
static void native_sha256(ELCall *call)
{
    char hex[65];

    sha256_text(api->GetStr(call, 0), hex);
    api->ReturnStr(call, hex);
}

/* sha256_file(str):str */
static void native_sha256_file(ELCall *call)
{
    const char *path = api->GetStr(call, 0);
    FILE *file;
    unsigned char chunk[65536];
    size_t read_length;
    Sha256 ctx;
    char hex[65];

    if (api->IsNone(call, 0)) {
        api->Error(call, "sha256_file: the path is NONE");
        return;
    }

    file = fopen(path, "rb");

    if (!file) {
        api->Error(call, "sha256_file: cannot open '%s' (%s)", path, strerror(errno));
        return;
    }

    sha256_init(&ctx);

    while ((read_length = fread(chunk, 1, sizeof(chunk), file)) > 0)
        sha256_update(&ctx, chunk, read_length);

    if (ferror(file)) {
        api->Error(call, "sha256_file: error reading '%s'", path);
        fclose(file);
        return;
    }

    fclose(file);
    sha256_final(&ctx, hex);
    api->ReturnStr(call, hex);
}

/* hash_info(str):dict - v2 */
static void native_hash_info(ELCall *call)
{
    const unsigned char *text = (const unsigned char *)api->GetStr(call, 0);
    char hex[65];
    ELDict *dict;

    if (!EL_HAS(api, DictNew) || !EL_HAS(api, DictSetInt) ||
        !EL_HAS(api, DictSetStr) || !EL_HAS(api, ReturnDict) ||
        !EL_HAS(api, DictFree)) {
        api->Error(call, "hash_info: needs plugin API v2 dict support");
        return;
    }

    dict = api->DictNew();

    if (!dict) {
        api->Error(call, "hash_info: out of memory");
        return;
    }

    sha256_text((const char *)text, hex);

    api->DictSetInt(dict, "djb2", (int32_t)djb2_hash(text));
    api->DictSetInt(dict, "fnv1a", (int32_t)fnv1a_hash(text));
    api->DictSetInt(dict, "crc32", (int32_t)crc32_hash(text));
    api->DictSetStr(dict, "sha256", hex);

    api->ReturnDict(call, dict);
    api->DictFree(dict);
}

/* ---- plugin entry points ---- */

EL_EXPORT int elp_Supports(void)
{
    return EL_PLUGIN_API_VERSION;
}

EL_EXPORT int elp_Load(const ELApi *a)
{
    if (a == NULL) return 1;
    if (a->version < 1 || a->version > EL_PLUGIN_API_VERSION) return 1;

    api = a;

    if (!api->Register("hash_djb2(str):int", native_djb2)) return 1;
    if (!api->Register("hash_fnv1a(str):int", native_fnv1a)) return 1;
    if (!api->Register("hash_crc32(str):int", native_crc32)) return 1;
    if (!api->Register("sha256(str):str", native_sha256)) return 1;
    if (!api->Register("sha256_file(str):str", native_sha256_file)) return 1;

    if (EL_HAS(api, DictNew) && EL_HAS(api, DictSetInt) &&
        EL_HAS(api, DictSetStr) && EL_HAS(api, ReturnDict) &&
        EL_HAS(api, DictFree)) {
        if (!api->Register("hash_info(str):dict", native_hash_info)) return 1;
    }

    return 0;
}
