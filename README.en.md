<div align="center">

<img src="docs/logo.png" alt="GitHub Aquarium" width="536">

**A pixel-art aquarium that fills up with fish as you contribute on GitHub**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://github-readme-aquarium.sehyeoncho.workers.dev/aquarium?username=SeHyeonCho&tz=Asia/Seoul&theme=night&scale=3">
  <img alt="SeHyeonCho's aquarium" src="https://github-readme-aquarium.sehyeoncho.workers.dev/aquarium?username=SeHyeonCho&tz=Asia/Seoul&theme=day&scale=3">
</picture>

**English** · [한국어](README.md)

</div>

**GitHub Aquarium** turns your GitHub activity into a fish collection.
Your tank starts with a baby fish that's yours alone, and a new fish swims in every 5 contributions.
Once in a while, a shiny Lucky fish shows up instead.
Keep contributing and watch your collection grow.

## <img src="docs/icons/sec_drop.png" width="24" align="absmiddle" alt=""> Getting started

Copy this line into your README and change `YOUR_ID` to your GitHub username.

```md
![GitHub Aquarium](https://github-readme-aquarium.sehyeoncho.workers.dev/aquarium?username=YOUR_ID)
```

That's it. No sign-up, no token, no GitHub Action. Your tank updates on its own as you contribute.

Dates and the day/night switch follow UTC by default. To use your own time zone, add `&tz=` to the URL, for example `&tz=America/New_York`. The [picker](https://github-readme-aquarium.sehyeoncho.workers.dev/pick?lang=en) fills it in for you.

### Dark mode

To match GitHub's light and dark themes, use a `<picture>` element:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://github-readme-aquarium.sehyeoncho.workers.dev/aquarium?username=YOUR_ID&theme=night">
  <img alt="GitHub Aquarium" src="https://github-readme-aquarium.sehyeoncho.workers.dev/aquarium?username=YOUR_ID&theme=day">
</picture>
```

If you use `&tz=`, add it to both URLs. Even with a fixed theme, it decides when a new day starts for your streak and yearly count. The [picker](https://github-readme-aquarium.sehyeoncho.workers.dev/pick?lang=en) can generate this snippet for you: turn on "Match GitHub dark mode".

## <img src="docs/icons/sec_fish.png" width="24" align="absmiddle" alt=""> Collecting fish

Contributions are everything counted on your GitHub contribution graph: commits, pull requests, issues, code reviews and discussions.

<table>
<tr><td align="center" width="120"><img src="docs/icons/buddy.png" width="32" alt=""><br><b>Buddy</b></td><td>Every tank starts with a baby fish. It grows as you contribute and is fully grown at 50 contributions. Its shape, colors and name are different for every account. It starts to shine at 100 total contributions and gains a new effect at 200, 300 and 500.<br><img src="docs/fish/fry.gif" alt="Baby buddy"> <img src="docs/fish/buddy.gif" alt="Example buddy"></td></tr>
<tr><td align="center" width="120"><img src="docs/icons/badge_1.png" height="27" alt="★"> <img src="docs/icons/badge_2.png" height="27" alt="★★"></td><td>You get a new fish every 5 contributions: ★ 75%, ★★ 25% (30% while you're on a 7-day streak). Pity: after 10 ★ in a row, the next fish is always ★★. Within each rarity, species you don't have yet come first.<br><img src="docs/fish/01.gif" alt="Goldfish"> <img src="docs/fish/04.gif" alt="Neon tetra"> <img src="docs/fish/05.gif" alt="Guppy"> <img src="docs/fish/09.gif" alt="Clownfish"> <img src="docs/fish/10.gif" alt="Blue tang"> <img src="docs/fish/12.gif" alt="Pufferfish"></td></tr>
<tr><td align="center" width="120"><img src="docs/icons/badge_3.png" height="27" alt="★★★"> <img src="docs/icons/badge_legend.png" height="27" alt="Legendary"></td><td>Unlocked by achievements only. Each achievement, such as a streak or a contribution milestone, has its own fish. <a href="#-achievements">See achievements</a><br><img src="docs/fish/37.gif" alt="Salmon"> <img src="docs/fish/32.gif" alt="Turtle"> <img src="docs/fish/39.gif" alt="Flying fish"></td></tr>
<tr><td align="center" width="120"><img src="docs/icons/lucky.png" width="32" alt=""><br><b>Lucky</b></td><td>Any species can show up as a Lucky fish with its own colors (1/64 chance, or 1/32 if you already have that species). A species that hasn't shone yet is guaranteed to be Lucky on its 12th catch. After that, each new catch of the same species has a 1/8 chance to raise its glow by one level, and you're guaranteed level 2, 3 and 4 after 4, 12 and 25 more catches. Level 4 is the max.<br><img src="docs/fish/plain_01.gif" alt="Goldfish" align="absmiddle"> → <img src="docs/fish/lucky_01.gif" alt="Lucky goldfish" align="absmiddle"></td></tr>
<tr><td align="center" width="120"><img src="docs/icons/gift.png" width="32" alt=""><br><b>Holiday fish</b></td><td>Contribute at least once during a holiday event to get that holiday's fish. There's a new fish every year. Current events are listed under Holiday events below.<br><img src="docs/fish/xmas.gif" alt="Christmas fish"> <img src="docs/fish/seollal.gif" alt="Seollal fish"></td></tr>
</table>

Which fish you get is deterministic. It comes from your GitHub user ID and the fish number, so you see the same tank on every refresh.

### Holiday events

| Holiday | Dates | Fish |
| --- | --- | --- |
| Seollal (Korean New Year) | 3 days before to 3 days after (February 4–10 in 2027) | A new fish every year |
| Christmas | December 18–25 | A new fish every year |

More holidays are on the way. The [picker](https://github-readme-aquarium.sehyeoncho.workers.dev/pick?lang=en) counts down to the next one, starting 60 days ahead.

## <img src="docs/icons/sec_book.png" width="24" align="absmiddle" alt=""> Collection and pinning

There are 54 species right now: ★ 12, ★★ 16, ★★★ 21 and Legendary 5. More species will be added over time. Species you haven't caught yet appear as silhouettes.

```md
![My Collection](https://github-readme-aquarium.sehyeoncho.workers.dev/collection?username=YOUR_ID)
```

<img alt="Collection card" src="docs/dex_day.png" width="744">

### Pin your favorites

Add `pin` with collection numbers to show those fish first. The remaining slots are filled automatically.

```md
![GitHub Aquarium](https://github-readme-aquarium.sehyeoncho.workers.dev/aquarium?username=YOUR_ID&pin=1,4,5)
```

Your buddy is #0, so add `pin=0` to always keep it in your tank.
The [picker](https://github-readme-aquarium.sehyeoncho.workers.dev/pick?lang=en) makes this easy: enter your username, select fish from your collection and copy the generated Markdown. It can generate the collection card too. It's available in English and Korean.

## <img src="docs/icons/sec_tank.png" width="24" align="absmiddle" alt=""> Tank and water

Your tank grows as your contributions add up, and the water gets clearer the more often you contribute.

<img alt="Tank sizes" src="docs/tiers.png" width="1000">

| Tank | Total contributions | Fish slots |
| --- | --- | --- |
| Fishbowl | 0 – 199 | 8 |
| Tank | 200 – 999 | 10 |
| Aquarium | 1,000 – 2,999 | 12 |
| Ocean | 3,000+ | 14 |

| Water | Active days in the last 30 days |
| --- | --- |
| Clear | 20+ |
| Normal | 5 – 19 |
| Murky | 0 – 4 |

Stars, followers, merged PRs and other stats add decorations to your tank, such as coral, a treasure chest or garden eels.

The scenery changes with the seasons: cherry blossoms in spring, a beach day in summer, falling leaves in autumn and snow in winter.

## <img src="docs/icons/sec_gear.png" width="24" align="absmiddle" alt=""> Options

Customize the card with URL parameters.

| Parameter | Description | Default |
| --- | --- | --- |
| `username` | Your GitHub username (required) | |
| `theme` | `day`, `night` or `auto` (night from 6 PM to 6 AM) | `auto` |
| `tz` | IANA time zone, e.g. `America/New_York`. Used for streaks, `theme=auto` and `season=auto` | `UTC` |
| `season` | `spring`, `summer`, `autumn`, `winter`, `auto` (by date) or `off` | `auto` |
| `scale` | `2` (496px), `3` (744px) or `4` (992px) | `2` |
| `pin` | Collection numbers to show first, e.g. `1,4,5`. Use `1:2` to also set that fish's Lucky level | |
| `lucky` | Show Lucky fish at a lower level (`1`–`4`) | Highest earned level |

`/collection` supports `theme`, `tz` and `scale` as well.

## <img src="docs/icons/sec_cup.png" width="24" align="absmiddle" alt=""> Achievements

Each achievement unlocks its own fish. There are 22 listed below, plus 4 hidden ones that are revealed when you unlock them. More achievements will be added over time.

To see how close you are to each one, enter your username in the [picker](https://github-readme-aquarium.sehyeoncho.workers.dev/pick?lang=en) and scroll down to Achievements.

<img src="docs/icons/badge_3.png" height="27" alt="★★★">

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/fish/45.gif" alt="Shrimp"><br><b>Shrimp</b><br><sub>7-day streak</sub></td>
    <td align="center" width="25%"><img src="docs/fish/25.gif" alt="Lanternfish"><br><b>Lanternfish</b><br><sub>30-day streak</sub></td>
    <td align="center" width="25%"><img src="docs/fish/37.gif" alt="Salmon"><br><b>Salmon</b><br><sub>50-day streak</sub></td>
    <td align="center" width="25%"><img src="docs/fish/46.gif" alt="Nautilus"><br><b>Nautilus</b><br><sub>100 active days</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/fish/32.gif" alt="Turtle"><br><b>Turtle</b><br><sub>365 active days</sub></td>
    <td align="center" width="25%"><img src="docs/fish/13.gif" alt="Discus"><br><b>Discus</b><br><sub>52 weekend days</sub></td>
    <td align="center" width="25%"><img src="docs/fish/38.gif" alt="Cleaner wrasse"><br><b>Cleaner wrasse</b><br><sub>Active 12 weeks in a row</sub></td>
    <td align="center" width="25%"><img src="docs/fish/24.gif" alt="Small shark"><br><b>Small shark</b><br><sub>30 contributions in a day</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/fish/39.gif" alt="Flying fish"><br><b>Flying fish</b><br><sub>100 contributions in a week</sub></td>
    <td align="center" width="25%"><img src="docs/fish/18.gif" alt="Golden carp"><br><b>Golden carp</b><br><sub>500 contributions in a year</sub></td>
    <td align="center" width="25%"><img src="docs/fish/40.gif" alt="Sturgeon"><br><b>Sturgeon</b><br><sub>1,000 contributions in total</sub></td>
    <td align="center" width="25%"><img src="docs/fish/41.gif" alt="Goby"><br><b>Goby</b><br><sub>First merged PR</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/fish/08.gif" alt="Sky betta"><br><b>Sky betta</b><br><sub>10 repositories created</sub></td>
    <td align="center" width="25%"><img src="docs/fish/29.gif" alt="Pink jellyfish"><br><b>Pink jellyfish</b><br><sub>20 issues opened</sub></td>
    <td align="center" width="25%"><img src="docs/fish/27.gif" alt="Golden angelfish"><br><b>Golden angelfish</b><br><sub>20 code reviews</sub></td>
    <td align="center" width="25%"><img src="docs/fish/23.gif" alt="Baby manta"><br><b>Baby manta</b><br><sub>10 PRs merged into other people's repos</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/fish/47.gif" alt="Hermit crab"><br><b>Hermit crab</b><br><sub>Contributed to 5 other repos</sub></td>
  </tr>
</table>

<img src="docs/icons/badge_legend.png" height="27" alt="Legendary">

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/fish/34_shadow.png" alt="???"><br><b>Humpback whale</b><br><sub>100-day streak</sub></td>
    <td align="center" width="33%"><img src="docs/fish/35_shadow.png" alt="???"><br><b>Great white shark</b><br><sub>1,000 contributions in a year</sub></td>
    <td align="center" width="33%"><img src="docs/fish/36_shadow.png" alt="???"><br><b>Whale shark</b><br><sub>5,000 contributions in total</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/fish/43_shadow.png" alt="???"><br><b>Orca</b><br><sub>A contribution every day for a year</sub></td>
    <td align="center" width="33%"><img src="docs/fish/49_shadow.png" alt="???"><br><b>Oarfish</b><br><sub>1,000 active days</sub></td>
  </tr>
</table>

Legendary fish stay hidden until you unlock them.

## <img src="docs/icons/sec_help.png" width="24" align="absmiddle" alt=""> FAQ

<details>
<summary>Why hasn't my tank updated?</summary>

Images are cached for 6 hours, and GitHub also caches images in READMEs, so changes can take a few hours to show up.
</details>

<details>
<summary>Do private contributions count?</summary>

Yes, if "Include private contributions on my profile" is enabled in your GitHub settings. Only the numbers on your contribution graph are used. Repository names and code are never read. Turning this setting on or off changes your contribution count, so later fish may change too. Deleting a repository you contributed to can also change fish you already have.
</details>

<details>
<summary>Can I get rare fish by making lots of small commits?</summary>

Mostly no. The fish you get every 5 contributions are always ★ or ★★, or their Lucky variants. ★★★ and Legendary fish are unlocked by achievements. A few of those are contribution milestones, like 1,000 contributions in a year, but most take more than extra commits, such as a long streak or merged PRs.
</details>

<details>
<summary>Will refreshing the page give me different fish?</summary>

No. Each fish is based on your GitHub user ID and its number in your collection order. Changing your username doesn't affect it either.
</details>

## Deploy your own instance

The public instance shares one GitHub token, so it can hit GitHub API rate limits when traffic is high. Running your own instance avoids that. It runs on the Cloudflare Workers free plan and needs a GitHub personal access token with no scopes.

```bash
git clone https://github.com/SeHyeonCho/github-readme-aquarium
cd github-readme-aquarium && npm install
npx wrangler secret put GITHUB_TOKEN
npx wrangler deploy
```

Then replace `github-readme-aquarium.sehyeoncho.workers.dev` with your Worker's URL.

## <img src="docs/icons/sec_paper.png" width="24" align="absmiddle" alt=""> License

[MIT](LICENSE)
