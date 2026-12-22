# Filament rack

A 3D printing filament library and inventory manager that looks and works like a real rack of spools.

**[Open the app](https://goransalzmann.github.io/filament-rack/)**

![Spools on shelves, with search and colour filters above them](docs/rack.jpg)

Pick a spool up and its colour fills the screen. Pull the end of the filament to log what a print used, or put the spool on the scale and type the reading.

![An orange spool picked up, with 910 g left and a handle to pull the filament](docs/spool.jpg)

## What it does

- Tracks spools and refills by brand, material, colour, finish, shelf and grams left. Each one gets a number to write on the real spool.
- Finds a spool from plain words, such as `petg blue 200g`, `nearly empty` or `to dry`.
- Reads the grams needed from a sliced `.gcode` or `.3mf` file and suggests a spool that has enough.
- Arranges the rack by shelf, colour, material or amount. Drag spools to move them between shelves.
- Keeps track of drying, sealed stock, empty reusable spools, and what to buy or what is on the way.
- Has undo, backup and restore as JSON, and export to a spreadsheet (CSV).

Print temperatures and drying times are typical values for each material. Check them against the label on your spool.

## Run it

Use it at <https://goransalzmann.github.io/filament-rack/>, with nothing to install.

To run your own copy, serve the folder. There is no build step:

```bash
python3 -m http.server 8000
```

Then go to <http://localhost:8000>. To look around with spools already on the shelves, press **Try a full sample rack**.

Your rack is saved in the browser you use, on that device. It does not sync to other browsers or devices, and it is tied to the address, so the hosted app and a local copy keep separate racks, and a local copy needs the same port each time. Clearing the browser's site data deletes it, and some browsers do that by themselves for sites you have not visited in a while. Save a backup file in **Setup** now and then. You can restore it in another browser to move your rack.

The app also runs as a Claude artifact with the `db` and `downloads` capabilities. There it uses the artifact's database instead of the browser.

The page loads three.js from cdnjs and two fonts from Google Fonts, so it needs an internet connection. Without WebGL it shows flat drawings instead of 3D.

## Files

| File | Contents |
| --- | --- |
| `index.html` | Page shell |
| `room.js` | The 3D scene: spools, shelves, scale, movement |
| `store.js` | Data, materials, saving and undo |
| `app.js` | Search, views and the spool, add and setup screens |
| `actions.js` | Buttons, forms, dragging, keyboard, sliced files, sample rack |
| `style.css` | Styling, light and dark |

## Keyboard

| Key | Action |
| --- | --- |
| `/` | Search |
| `n` | Add spools |
| `←` `→` | Previous or next spool while one is picked up |
| `Ctrl`+`Z` or `Cmd`+`Z` | Undo |

## License

[MIT](LICENSE)
