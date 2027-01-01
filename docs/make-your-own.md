# Make a build from your own sets

From an empty folder to a new build in the app, for sets that nobody here has. You do not need to write code: an AI agent does the designing, and programs check its work. You choose, look and decide.

![The app with a new build on its first page: a light blue robot that sits in a meadow, with flowers on its head, in its chest and on its feet](images/readme/robot.jpg)

*This one came out of trying this guide: a clean copy of the repo, two sets (10698 and 31058), and an agent that was given only the brief and these docs. 129 pieces, 25 steps, and all five checks pass. Its design is [`designs/robot.ts`](../designs/robot.ts).*

**Read this first:**

- **You need an AI agent** that can run commands, write files and look at pictures. Everything here was made with [Claude Code](https://claude.com/claude-code). Others may do as well; nobody has tried. The agent is the only part that can cost money.
- **It is not quick.** See [How long it takes](#how-long-it-takes-and-what-it-costs).
- **Passing is not the same as looking good.** The first large build of this project, [the whale](whale.md), passed every check, and its judge still named much to mend.

## 1. Get it running

You need [Node](https://nodejs.org) 24 or newer, Google Chrome, `git`, `unzip` and `tar`, and about 1 GB of disk. It was made and tried on one Mac with Apple silicon and Node 26; Linux and Windows have not been tried.

```sh
git clone https://github.com/fpopa/lego.git brick-builds
cd brick-builds
npm install
npm run data         # the part library: 140 MB to download, 640 MB on disk
npm run data:sets    # the catalog of sets: 53 MB to download, 226 MB on disk
npm run app          # prints an address: open it in your browser
```

The app runs on your own computer, and so does everything else in this guide except the agent. `Ctrl+C` stops it.

## 2. Tell it your sets

Open "Sets", type the number on a box, and add it. "1 box" under a set is for having more than one. Switch off "Use its pieces" under a set that is to stay whole: it stays on the list, but no build may use it. The list stays on your computer, in `~/.brick-builds/sets.json`.

The builds that come with this repo are made of other people's boxes, so the app will say how many pieces you lack, and which sets have them. "Dismiss" puts them away. Adding a set can complete one of these builds, and the app tells you when it does. It never makes a new design: that is what the rest of this guide is for.

For the agent, and to see what you have to work with:

```sh
npm run inventory -- --mine           # the sets in the app, without those switched off
npm run inventory -- --mine --list    # every piece, by shape and color
```

It first names the sets it counts, such as `10698-1 31058-1:2`; `:2` is two boxes. You can also name sets yourself: `npm run inventory -- 10698 31058:2`.

- **"Connections not described"**, at the end, lists parts that the checker cannot answer for, such as some tires and window panes. A build with them may never pass. The brief tells the agent to leave them out; [connections.md](connections.md#our-own-data) says how to describe one.
- "Unsure" pieces are in some versions of a set only. Builds do not rely on them.
- Look at the slopes, curves and tiles more than at the total. Plain bricks alone make plain walls.

## 3. Give the agent its brief

The brief is [briefs/designer.md](briefs/designer.md). Copy it, and fill in the first part: your sets, the size, the subject and a name.

```sh
cp docs/briefs/designer.md my-brief.md
```

**Start small, with about 150 pieces.** That shows you the whole way at a fraction of the time.

Then start your agent in the folder of the repo and tell it: "Read `my-brief.md` and do it." It will want to run the commands of this repo, write `designs/<name>.ts`, and open the pictures it takes. Let it look at its pictures: without that it works blind.

While it works, you can look too:

```sh
npm run app -- designs/my-build.json      # in 3D and step by step; reloads when the file changes
```

What you say here counts most. The agent is good at making things fit and weaker at seeing what looks wrong. "The roof looks like a hat" is worth more than any rule.

## 4. The five checks

`npm run design -- designs/my-build.ts` ends with one line for each:

| Line | It asks |
|---|---|
| `collision` | Do no two pieces take up the same space? |
| `connection` | Is every piece joined to the rest? |
| `stability` | Does it stand and hold together, finished and after each step? |
| `order` | Can each piece be brought to its place in its step? |
| `inventory` | Do you have the pieces? |

All five have to say `pass`. `unknown` is not a pass: it means that the data cannot tell. The agent reads the findings and mends what they name. What the checks cannot see is listed in [checker.md](checker.md#when-not-to-trust-it).

## 5. Have it judged

Optional, and worth it for a build that you want to show. An agent that has worked on a build for hours no longer sees it. So ask one that knows nothing.

1. Make a folder **outside the repo**, so that the judge finds no notes, no earlier scores and no opinions:

   ```sh
   mkdir -p ../judging/pictures ../judging/refs
   npm run render -- designs/my-build.json --angle=35,18 --out ../judging/pictures/front-right.png
   npm run render -- designs/my-build.json --angle=-35,18 --out ../judging/pictures/front-left.png
   npm run render -- designs/my-build.json --angle=0,5 --out ../judging/pictures/front-eye-level.png
   npm run render -- designs/my-build.json --angle=145,20 --out ../judging/pictures/back.png
   npm run render -- designs/my-build.json --angle=35,55 --out ../judging/pictures/from-above.png
   ```

2. Write what the build is into `../judging/pictures/about.txt`, in a sentence or two.
3. Put pictures of three to six official sets of similar size and subject into `../judging/refs/`, with the set number in the file name. Photos of sets that you have built are the best. Pictures from elsewhere belong to others: look at them, and do not publish or commit them.
4. Copy [briefs/judge.md](briefs/judge.md) from the line on to `../judging/brief.md`, and end it with the names of all files.
5. Start a **new** agent in that folder. With Claude Code:

   ```sh
   cd ../judging
   claude -p --safe-mode "Read brief.md and do what it says."
   ```

Ask two judges, each on its own. Here, two judges of the same build were never more than about an eighth of a point apart. Give the designer their reports, not only the scores, and let it mend the first two or three things. After that, more rounds bring less and less.

### What the judges gave

Our own bar is 4.0 of 5 on average with nothing below 3. All seven large builds in this repo are below it:

| Build | Average, of 5 |
|---|---|
| [The Seam](sewing.md) | 3.97 |
| [Number Five and a Half](street.md) | 3.94 |
| [The Tug That Brought an Island Home](tug.md) | 3.84 |
| [The Day Shift](day-shift.md) | 3.69 |
| [The Lodger](lodger.md) | 3.63 |
| [Afraid of the Dark](afraid.md) | 3.41 |
| [The White Whale Who Came Home](whale.md) | 3.1 |

The Day Shift, The Lodger and Afraid of the Dark were mended after that and not judged again. Nor was the whale, which got another floor. The three small builds were not judged. The judges were AI agents: no person has judged any of them that way.

## 6. Put it into the app

```sh
npm run add-build -- designs/my-build.json --name my-build --preview    # writes to out/builds/
npm run app -- --builds out/builds                                      # shows only the previews
```

Its story, the color of its page, and the sides and captions of its pictures are in `out/builds/my-build/about.json`: change them, and run the first command again. [home.md](home.md#adding-a-build) describes the file. When you like it:

```sh
npm run add-build -- designs/my-build.json --name my-build
npm run app
```

This checks all five rules again and writes nothing unless each one passes. It takes over the words of the preview.

Open the build and choose "Build it". Then get out the boxes. Its page says which ones to open.

**Go gently with the real bricks.** No build of this project has been built by hand yet. The checks are strict, but they are calculations: see [what they cannot see](checker.md#when-not-to-trust-it). If a step does not work, that is worth knowing: note the step and what happened.

## When something goes wrong

| What you see | What it is |
|---|---|
| `No part data in ...` | `npm run data` has not run |
| Pictures fail, or Chrome is not found | Name the program: `CHROME_PATH=/path/to/chrome npm run render -- ...` |
| `not in stock: ...` | The design uses pieces that you do not have. The agent has to change the design, not the list |
| `connection: unknown` | A part whose connections nobody described: take another one |
| `add-build` says `inventory: fail`, `design` does not | The design names other sets than those in use in your app. Make the two the same: `npm run inventory -- --mine` names yours |
| A build is not in the app | The terminal where `npm run app` runs names it, with the reason |

A trial that must not touch your own list can have another: `BRICK_SETS_FILE=trial.json npm run app`.

## How long it takes, and what it costs

Only what we have seen, all of it with Claude Code:

| | Time | Used |
|---|---|---|
| The robot above, 129 pieces, one agent, one go | 10 minutes | About 200,000 tokens, as Claude Code counted them |
| One judge of the robot, without reference pictures | Under half a minute | $0.23 at the prices of the API |
| Each of the first three large builds, 553 to 840 pieces | About four hours | Not recorded |

- The robot is what one go gives: a face one likes, and arms that do not read as arms. The judge gave it 3.1 of 5.
- The four hours run from the first rough model to the version in the app. They hold several rounds of judging and rebuilding, waits for both, and other agents at work on the same computer.
- Expect several times the tokens of the robot for a large build. How many, we do not know. A subscription may limit how much you can use in a few hours; with an API key, set a limit before you start.
- Checking and drawing are free and quick: seconds for a small build, up to half a minute for a large one.
