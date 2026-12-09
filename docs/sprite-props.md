# From a flat picture to a rigged splat prop

A pixel-art sprite drawn from the side can become a thing with a front, a back and a thickness, with bones and
moves, that every style draws and that sprite sheets are baked from. This is the first version of that: a command
and a recipe file. Nothing on the site uses it yet.

```
npm run sprite -- fish.png fish.recipe.json --map
```

writes `fish.glb` (rigged splats: open it on Splat Creatures with Open a rigged .glb, or in Scene Creator's Props
with Open a model) and `fish.parts.png`, the sprite with each part tinted and each bone a dot, for checking the
recipe against the picture.

## Why a recipe

A picture holds no depth, and a depth model guesses badly on flat pixel art. So the depth is a rule a person or an
assistant writes down by looking at the picture: which pixels are which part, how thick each part is, where it
bends. From the picture's own side the result is the picture, pixel for pixel; what the recipe decides is how it
looks from everywhere else.

## The steps

1. **Read the art's own pixels.** A screenshot is a blown-up copy: `grid: [columns, rows]` is the sprite's real
   size, and each art pixel is read at its middle.
2. **Cut it out.** `background: "corner"` takes away whatever joins the picture's edge in the corner's color
   (`"alpha"` for a see-through PNG). `outline: "drop"` peels the dark line round the edge, for styles that draw
   their own.
3. **Split it into parts.** Each part has a `region`, outlines in art pixels; the part with none takes the rest.
   Earlier parts take a pixel first.
4. **Give each part a depth.** `round` parts puff up like a pillow from the edge of everything round, `thick`
   pixels each way at most; `flat` parts (fins, spines) are a sheet. A part with `over: true` lies on whatever is
   drawn under it, on both sides (a side fin, an eye patch), and the part under it is filled in beneath.
5. **Put bones on it.** A bone is a dot on the picture with a parent. A part hangs on one bone, or on several in a
   row, and is then shared out along them so it bends. For an `over` part, a bone named `<bone>.far` moves the far
   side's copy by itself.
6. **Write moves.** A move is a list of swings: a bone, an axis (`y` is up, so a fish's tail swings about `y`; `z`
   comes out of the picture, so a jaw opens about `z`), degrees, whole `times` a loop, a `phase` and a `bias`.

## What it is good and bad at

- Good: sprites of one thing seen square from the side or the front, with a clear outline. The far side is the near
  side again, which is right for most creatures and props.
- Only as good as the recipe: anything the picture hides (the inside of a mouth, the top of a head) is whatever the
  puffing makes of it. Seen end on, a lifted sprite is a rounded slab.
- Not for: three-quarter views (the picture's own foreshortening is baked in), scenes, or things whose two sides
  differ.

## Still to do

Light given off (a lure's glow), finer blobs than one a pixel, a page to drop a picture on and draw the parts and
bones by hand, morphs for squash and stretch, and cutting the result for the pixel renderer with paint a pixel at
a time.

## What the first fish taught (2026-12-09)

- Set `"outline": "fill"` for anything with round parts. Left dark, the sprite's outline becomes the whole rim of a
  puffed-up part: a black stripe down the middle of the thing seen end on.
- A lure, a bulb or an eye on a stalk is a `ball` (a true sphere as big as its pixels cover), with `"glow": true`
  when it gives light: its colors are drawn at full strength, which pixel art gives a halo, and its blobs are marked
  in the file (`_GLOW`).
- A fin that lies on the body is an `over` part on a bone put at its root, where it joins the body. The bone stands
  on the body's surface by itself, so swing it about `y` with a `bias` that keeps it opening outward (the far side's
  bone the other way). Swung about a bone in the body's middle, it passes through the body.
- An open mouth wants parts of its own, thinner than the head round it, or the teeth are a slab as wide as the head.
- End on is still the weak view: a side view says nothing of how wide a thing is or what its face looks like.
