# Development level: how to build, package and install the extension.
UUID      := tiling-my-gnome@augvic
SRC       := tiling_my_gnome
BUILD     := build/$(SRC)
DIST      := dist
INSTALL   := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)

.PHONY: all build test typecheck schemas pack install uninstall enable disable clean logs

all: build

node_modules:
	npm install

test: build
	gjs -m tests/run.js

typecheck: node_modules
	npx tsc --noEmit

build: node_modules
	rm -rf $(BUILD)
	npx tsc
	cp $(SRC)/metadata.json $(BUILD)/
	cp $(SRC)/stylesheet.css $(BUILD)/
	cp -r $(SRC)/icons $(BUILD)/
	mkdir -p $(BUILD)/schemas
	cp $(SRC)/schemas/*.gschema.xml $(BUILD)/schemas/
	glib-compile-schemas $(BUILD)/schemas

pack: build
	mkdir -p $(DIST)
	cd $(BUILD) && zip -qr ../../$(DIST)/$(UUID).shell-extension.zip .
	@echo "Pacote: $(DIST)/$(UUID).shell-extension.zip"

install: build
	rm -rf $(INSTALL)
	mkdir -p $(INSTALL)
	cp -r $(BUILD)/. $(INSTALL)/
	@echo "Instalado em $(INSTALL). Faça logout/login (Wayland) e rode: make enable"

uninstall:
	rm -rf $(INSTALL)

enable:
	gnome-extensions enable $(UUID)

disable:
	gnome-extensions disable $(UUID)

logs:
	journalctl -f -o cat /usr/bin/gnome-shell | grep --line-buffered -i 'tiling-my-gnome'

clean:
	rm -rf build $(DIST)
