# Portfolio Effects

A Claude skill that adds memorable, interactive signature elements to a personal portfolio, personalised with your photo, name and colours. Ask Claude to "make my portfolio more memorable" or "add a lanyard badge to my site", and it picks an element, cuts out and crops your photo, matches your fonts and colours, installs it in your stack (plain HTML, React, Next, Astro, Vue, Svelte) and checks it on desktop and phone.

**[See it live, with ten remixes and a prompt for each →](https://kostyabuilds.com/portfolio-effects/)**

## Elements

- **[Lanyard Badge](skills/portfolio-effects/lanyard-badge/)**: a conference pass for the hero. It drops in on load, swings on a rope when dragged, and flips to an easter egg on the back.
- **[Dot Portrait](skills/portfolio-effects/dot-portrait/)**: a closing moment. As the visitor scrolls to the end, a cloud of dots bursts, gathers into your portrait and hands over to the sharp photo. Scroll back up and it peels away into dots again.

Both are standalone JavaScript files with no build step (three.js r128 from a CDN), with reduced-motion and no-WebGL fallbacks. Open each folder's `index.html` over http to try them.

## Install

**Claude Code, as a plugin (recommended, gets updates):**

```
/plugin marketplace add kbyvaltcev/portfolio-effects
/plugin install portfolio-effects@kostyabuilds
```

**Claude Code, as a plain skill:** copy `skills/portfolio-effects` into `~/.claude/skills/` (for you) or `.claude/skills/` in a project.

**Claude apps (claude.ai, desktop):** zip the `skills/portfolio-effects` folder, then go to Customize > Skills, choose Upload a skill, and pick the zip. Code execution must be on in Settings > Capabilities.

Then ask Claude for it in your site's project, for example: "Add the lanyard badge to my hero with my photo, me.jpg".

## Repository layout

```
.claude-plugin/          plugin and marketplace manifests
skills/portfolio-effects/
  SKILL.md               what Claude follows
  lanyard-badge/         component, demo, README with every option
  dot-portrait/          component, demo, README with every option
  scripts/               photo cut-out and head-and-shoulders crop helpers
showcase/                the live showcase page with ten remixes (kostyabuilds.com/portfolio-effects)
```

Elements were extracted from [kostyabuilds.com](https://kostyabuilds.com) and made standalone.

## License

MIT. See [LICENSE](LICENSE).
