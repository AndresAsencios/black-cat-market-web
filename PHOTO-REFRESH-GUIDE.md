# Black Cat Market — Product photo refresh

Extract into Downloads and copy the 27 JPEGs within products/ into the existing project directory public/images/products/. Overwrite only the files named in this pack, not the directory itself. All filenames match existing starter product filenames. Keep every other product image, photos.json, and no-image.jpg in place. This pack includes the first three previously delivered replacements.

The images are original AI-generated illustrative food photography, not supplier photos. The 24 new replacements are 512x512 square JPEG files; the first three are 1000x1000. The new images use a consistent warm dark olive/wood editorial style. The other 33 nonempty starter photos are retained as usable, not normalized or checked against the current live product descriptions.

No backend, data, configuration, dependencies or JavaScript changes. If your live API has additional products or alternative filenames, review those separately. Do not remove the Smartphone test product as part of this image-only update; decide on the demo data strategy separately.

After copying: run git status --short, review the changed JPEGs, then use git diff --check. Verify catalog, product image detail and cart display. If you already applied the first pack, three of the images may be unchanged.
