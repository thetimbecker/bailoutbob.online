# Boxedwine runtime setup

- `boxedwine-shell.js`, `boxedwine.js`, `boxedwine.wasm`, `browserfs.boxedwine.js` and `jszip.min.js` came from `https://www.boxedwine.org/boxedwine/build/default/`. `minWine31v6.zip` came from `https://www.boxedwine.org/boxedwine/fs/minWine31v6.zip`. The Wine archive is 20,334,221 bytes and contains `winevdm` and `wineoss`. Exact build-source correspondence and public license packaging belong to the final milestone.

- The Boxedwine shell accepts fixed `Config.urlParams` such as `root=minWine31v6&app=bailobob-aol&p=BAILOBOB.EXE&sound=true`. Pick a deterministic guest working directory. Keep public progress parameters separate from emulator configuration. Resume the emulator audio context from a user gesture if the browser suspends it. See [the official configuration guide](https://www.boxedwine.org/documentation/web-build-configuration/) and [upstream web setup](https://github.com/danoon2/Boxedwine/blob/master/docs/How-To-Create-FileSystem-For-Web.md).
