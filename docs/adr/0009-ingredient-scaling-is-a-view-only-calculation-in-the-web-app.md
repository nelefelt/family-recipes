# Ingredient scaling is a view-only calculation in the web app

A recipe stores its **Portions** (optional) and each ingredient's amount as written. Changing the portions on the recipe page only changes what the page shows. The web app works out each amount from the stored amount and portions every time, rounds it for display, and never sends it back: the API has no scaling endpoint, nothing scaled is saved, and the recipe form always shows the stored values. The chosen portions live only in the page address, `?portions=6`, so they survive a reload on a phone that slept mid-cooking, while a plain link to the recipe always shows it as written.

Only an ingredient with a stored numeric amount is scaled. Text is never parsed: a range such as "2–3 msk" or "saften av 1/2 citron" stays as written, with a note on the page, and units are never converted. Guessing at free text would invent data, which the recipe import already refuses to do.

## Considered Options

- **Save scaled amounts, or offer to rescale them in the form.** Rounded values would become the new original, and repeated scaling would drift from what the creator wrote.
- **Scale in the API.** A second shape of the recipe for every portion count, for arithmetic the browser does instantly and offline.
- **Remember the choice in `localStorage`.** A recipe would reopen days later scaled without any sign why, which reads as changed data.
- **Parse ranges and amounts in text, or store ranges as min and max.** Parsing guesses; a stored range is a model change worth its own issue if the need shows up.
