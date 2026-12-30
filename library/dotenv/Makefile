CC = gcc
CFLAGS = -std=c99 -Wall -Wextra -O2
INCLUDE = -Isdk

ifeq ($(OS),Windows_NT)
    TARGET = dotenv.dll
else
    TARGET = dotenv.so
    CFLAGS += -fPIC
endif

all: $(TARGET)

$(TARGET): src/dotenv.c sdk/elplugin.h
	$(CC) $(CFLAGS) $(INCLUDE) -shared $< -o $@

clean:
	rm -f $(TARGET)

.PHONY: all clean
