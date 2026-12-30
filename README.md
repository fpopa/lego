# lego

An app that takes the LEGO sets you own and proposes ambitious new builds from their pieces, with step-by-step instructions.

So far: a home for the sets you own, the pieces of any set, the file format for builds, a checker for them, and step-by-step instructions.

![A small brick cottage with a deck chair and a flag](docs/images/cottage.jpg)

```sh
npm install
npm run data                              # downloads the part library, about 140 MB, 630 MB unpacked
npm run data:sets                         # downloads the catalog of sets, 53 MB, 226 MB unpacked
npm run app                               # opens the home: your sets, and what to build from them
npm run inventory -- 60411:2 40904        # the pieces of two boxes of one set and one of another
npm run part -- 3001                      # what the library knows about a part
npm run validate -- examples/gate.json    # checks a build file
npm run render -- examples/cottage.json   # draws one, into out/
```

Needs Node 24 or newer, `unzip` and `tar`, and Google Chrome for the pictures.

- [The home](docs/home.md)
- [The app for one build](docs/app.md)
- [The inventory of your sets](docs/inventory.md)
- [The build format](docs/build-format.md)
- [Rendering](docs/rendering.md)
- [Writing a design](docs/designing.md), and [three concepts](docs/concepts.md)
- [Connection points](docs/connections.md)
- [Working on this repo](AGENTS.md)
- [Whose data this uses](ATTRIBUTION.md)

A personal project, not affiliated with or endorsed by the LEGO Group.
