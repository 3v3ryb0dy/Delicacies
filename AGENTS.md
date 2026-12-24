# Cookbook

Before adding or editing a recipe, read [Adding a Recipe and Recipe writing style](docs/README.md).
Use the guide as the authority for ingredients, amounts, preparation, pairings and publication.
For a status-only change, preserve the existing recipe and photo.

For new recipes and replacement photos, follow [the photo workflow](docs/image-generation.md).
Review the image against ingredient quantities and preparation before saving the WebP, German alt text and exact prompt.

Before finishing recipe work, complete the [editorial review](docs/README.md#editorial-review)
for each changed recipe. Check the [ingredient amounts](docs/README.md#ingredient-amounts-in-preparation)
in every method. When a rule changes, update the guide, automated check and regression tests together.
Run `npm run readme` then `npm run ci` and inspect the diff and untracked files.
Report any unresolved editorial questions and any checks that failed or were skipped.
