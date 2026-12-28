# Recipe Image Generation

This guide describes how the recipe photos for this cookbook are created. The goal is a consistent,
calm look across all recipes: warm, natural, homemade, and without commercial or restaurant styling.

## Workflow

For a recipe with selectable variants, start with [Variant photos](#variant-photos).

1. Copy the prompt below.
2. Replace the placeholders: `[DISH NAME]` and `[KEY INGREDIENTS / APPEARANCE]`.
3. Generate the image.
4. Review the result: are all ingredients plausible and recognizable? Does the portion look realistic?
5. For Gemini, follow [Gemini color correction](#gemini-color-correction). For ChatGPT and other sources,
   place the PNG or JPEG under `recipes/images/` and run `npm run images:webp`. This creates or updates
   the same-name WebP without color correction and retains the source file.
6. Review the finished WebP. Set `image` and German `imageAlt` in the recipe frontmatter. Save the slug,
   alt text and exact submitted prompt in [recipe-image-prompts.json](recipe-image-prompts.json).
   For Nano Banana 3, include `"mode": "Gemini – Nano Banana 3"` on the image record.

## Variant photos

Use one photograph as the visual reference for the entire recipe. Switching variants
should change the food that differs while the rest of the scene stays in place.

1. Choose the most useful view of the dish. It can be any variant, even if another
   variant appears first on the page. Generate the reference with the cookbook prompt
   below or reuse an approved original. Keep the full-size, uncropped, uncorrected 4:3
   JPEG outside the repository. If it is missing, recover the original download before
   editing or choose a new reference for the whole set.
2. In a fresh Nano Banana 3 chat for **each** alternative, attach that same original
   JPEG first. Never start from a published WebP, a corrected preview or the previous
   edit. Use a short edit prompt that names the exact changes and preserves the rest.
   If two ingredients look too similar, attach a second photo for the ingredient only.
   Describe a distinguishing cut, color or texture supported by the recipe.
3. Download each result at full size. Apply [Gemini color correction](#gemini-color-correction)
   once to each original JPEG, including the reference. Choose the crop and horizontal
   center once for the set and reuse both values. If a crop cuts off food, adjust it
   for the whole set or retry the edit. Keep the 4:3 aspect ratio.
4. Compare the corrected images side by side and switch between them at recipe-card
   size. Check that the ingredients are distinguishable, portions match the recipe and
   the plate, props, angle, shadows and framing stay aligned. Save each approved WebP
   under its own variant slug.
5. In [recipe-image-prompts.json](recipe-image-prompts.json), keep each image’s exact
   prompt and German alt text. Record the same `mode`, `crop` and `center` on all
   variants, including defaults of `0` and `50`. Set `originalJpeg` on the reference
   to its original filename. On each edit, list `referenceImages` in upload order,
   starting with that filename. The recipe check compares these records. Visual review
   confirms the actual color and composition.

For example, Bún uses the pork photo with `--crop 10 --center 50` for all three variants.
Spekulatiustorte uses the apple photo with `--crop 12 --center 50` for both variants.
An edit prompt for the cherry version could read:

> Replace the pale sponge with dark chocolate sponge and the apples and raisins with
> sour cherries in thick cherry pudding. Preserve the layer heights, cream, biscuit,
> plate, fork, background, lighting, camera angle and 4:3 framing.

## Gemini color correction

Download the original 4:3 JPEG with Gemini’s full-size download button. Keep it outside
`recipes/images/` so a later bulk conversion cannot overwrite the corrected photo. Install
`cwebp` (on macOS, `brew install webp`) and run `npm install` for Sharp.

Preview one original at a time. The default keeps the full frame.

```sh
npm run images:gemini -- ~/Downloads/dish.jpeg /tmp/dish.webp
```

Check the color and framing at recipe-card size. If there is too much empty tabletop,
try a tighter crop. This example removes 10% of each dimension in total and centers
the crop slightly left of the original midpoint.

```sh
npm run images:gemini -- ~/Downloads/dish.jpeg /tmp/dish-close.webp --crop 10 --center 48
```

`--crop` accepts 0–12 percent. The crop stays vertically centered and keeps the 4:3 ratio.
`--center` is the horizontal midpoint as a percentage of the original width (default 50).
Keep the food visible, especially skewer ends, cut surfaces and small bowls of sauce.
Once reviewed, copy the chosen WebP to the recipe’s actual image path, including the
variant name when applicable. Only commit the WebP. The command writes one file and
requires `--force` to replace an existing output.

Use the **original Gemini JPEG** for every run. The tool does not infer provenance from
filenames or prompt records. Applying the preset twice compounds the color shift.
The approved comparison preset (column C) multiplies saturation by 1.04, then applies
RGB gains of 1.107, 1.067 and 1.015 with an offset of −12 per channel. Sharp passes a
quality-97 JPEG with 4:4:4 chroma sampling to the standard WebP encoder (quality 90,
method 6). These are processing settings and stay out of the generation prompt.

## Recipe image paths

The `image` field accepts a filename or a path without an extension:

```yaml
image: images/pad-thai
imageAlt: Pad Thai in einer Keramikschale
```

An existing exact filename takes priority. Otherwise, the same name is tried with `.webp`, `.png`,
`.jpg`, then `.jpeg`. This keeps older recipe references working after converting an image to WebP.
Keep only the desired photo for each name to avoid ambiguity. If no matching file exists, the build
reports a missing image; recipes without an `image` field keep their placeholder.

The image must show the actual recipe. Do not invent ingredients, garnishes, or side dishes that are
not part of the recipe file.

## Prompt Template

```text
Create a realistic editorial food photograph of [DISH NAME].

The finished dish should accurately reflect these key ingredients and characteristics:
[KEY INGREDIENTS / APPEARANCE]

Presentation:
Serve the dish in/on [PLATE OR BOWL], styled naturally as homemade food rather than fine dining. The portion should look generous, appealing, and believable. Avoid unnecessary garnishes or ingredients that are not part of the recipe.

Photography style:
Warm modern European cookbook photography, understated and natural. Soft daylight coming from one side, gentle realistic shadows, slightly warm white balance, rich but believable food colors, subtle texture, and a calm editorial atmosphere.

Composition:
Photograph from a natural three-quarter angle, slightly above the dish. Keep the food clearly recognizable and make it the visual focus. Use an uncluttered composition with some negative space around the dish. Do not crop important parts of the food.

Setting:
Warm cream or light beige tabletop/background, simple handmade ceramic tableware, restrained natural materials such as linen or wood. Include at most one or two subtle props. A small muted burnt-orange accent may appear in a napkin, ceramic detail, or other unobtrusive element.

Aesthetic:
Personal cookbook, warm, timeless, slightly rustic, contemporary European, appetizing but not glossy or commercial. The image should feel like a beautifully photographed meal someone genuinely cooked at home.

Realism:
Natural food texture, realistic portions, plausible ingredient placement and cooking results. Avoid exaggerated perfection, excessive shine, artificial symmetry, oversaturated colors, impossible food structures, or obviously AI-generated details.

No text, labels, logos, people, hands, packaging, restaurant setting, elaborate tablescape, decorative flowers, or unrelated food.

Aspect ratio: 4:3.
```

## Placeholders

| Placeholder                      | Content                                                                 |
| -------------------------------- | ----------------------------------------------------------------------- |
| `[DISH NAME]`                    | Name of the dish, e.g. "creamy leek and cheese soup"                    |
| `[KEY INGREDIENTS / APPEARANCE]` | Main ingredients, consistency, color, and plating taken from the recipe |
| `[PLATE OR BOWL]`                | Specific tableware, e.g. "a shallow cream ceramic bowl"                 |

## Aspect Ratio

Always generate images in `4:3`. The aspect ratio is fixed in the prompt and must not be changed, so
all recipe photos share the same proportions and fit the recipe cards without cropping.

## Notes

- For dishes with unusual textures (soups, sauces, doughs), describe in the placeholder how the
  result actually looks instead of relying on the image model.
- Only save and reference the image after reviewing it; the `image` frontmatter field points to the
  path relative to the recipe file, i.e. the path under `recipes/images/`.
- The prompt intentionally avoids top-down table shots and unusual perspectives. The calm
  three-quarter view is part of the recognizable style.
