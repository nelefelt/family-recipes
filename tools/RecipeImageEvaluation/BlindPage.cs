using System.Net;
using System.Text;

// The page to judge on: each recipe with its images in random order under letters only. Nothing on it says
// which provider or variant made an image; the image ids are random and only key.json maps them.
static class BlindPage
{
    private static readonly string[] Criteria = ["Fotorealism", "Recepttrohet", "Visuell kvalitet"];

    public static string Render(IReadOnlyList<TestRecipe> recipes, IReadOnlyList<KeyEntry> entries)
    {
        var html = new StringBuilder($$"""
            <!DOCTYPE html>
            <html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Blindtest: AI-bilder för recept</title>
            <style>
            body{font-family:system-ui,sans-serif;background:#f8f8f5;color:#202620;margin:0;padding:24px;line-height:1.5}
            main{max-width:1200px;margin:0 auto}
            section{background:#fff;border:1px solid #e2e5e0;border-radius:24px;padding:20px;margin:0 0 24px}
            h1{font-size:24px;margin:0 0 4px} h2{font-size:20px;margin:0} .kind{color:#626a63;font-size:14px}
            details{margin:8px 0 16px;font-size:14px;color:#3a423b} summary{cursor:pointer;color:#16382c;font-weight:600}
            .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
            figure{margin:0} figcaption{font-weight:600;margin:6px 0}
            .frame{overflow:hidden;border-radius:16px;background:#f1f2ef;aspect-ratio:3/2}
            body.c169 .frame{aspect-ratio:16/9} body.c43 .frame{aspect-ratio:4/3}
            .frame img{width:100%;height:100%;object-fit:cover;display:block}
            .failed{display:flex;align-items:center;justify-content:center;height:100%;color:#8a6118;background:#fff6e0}
            label{font-size:13px;display:flex;justify-content:space-between;gap:8px;margin:4px 0}
            select{font-size:13px} textarea{width:100%;min-height:56px;font:inherit;font-size:14px;border:1px solid #e2e5e0;border-radius:12px;padding:8px;box-sizing:border-box}
            .best{margin-top:8px;font-weight:600;color:#16382c}
            .bar{position:sticky;top:0;background:#f8f8f5;padding:8px 0 16px;z-index:1;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
            button{font:inherit;border:1px solid #e2e5e0;background:#fff;border-radius:999px;padding:6px 14px;cursor:pointer}
            button[aria-pressed=true]{background:#e8efea;border-color:#16382c}
            #out{min-height:120px;font-family:ui-monospace,monospace;font-size:12px}
            </style></head><body><main>
            <h1>Blindtest: AI-bilder för recept</h1>
            <p class="kind">Betygsätt 1–5 för varje bild och välj den bästa per recept. Bilderna ligger i slumpad ordning. Klicka på en bild för full storlek.</p>
            <div class="bar" role="group" aria-label="Beskärning">
            <span class="kind">Visa som:</span>
            <button type="button" data-crop="" aria-pressed="true">Original 3:2</button>
            <button type="button" data-crop="c169" aria-pressed="false">Receptsida 16:9</button>
            <button type="button" data-crop="c43" aria-pressed="false">Receptkort 4:3</button>
            </div>
            """);

        foreach (var recipe in recipes)
        {
            var images = entries.Where(entry => entry.RecipeId == recipe.Id).OrderBy(_ => Random.Shared.Next()).ToList();
            html.Append($"""
                <section data-recipe="{E(recipe.Id)}">
                <h2>{E(recipe.Title)}</h2><span class="kind">{E(recipe.Kind)}</span>
                <details><summary>Receptet</summary>
                <p><strong>Ingredienser:</strong> {E(string.Join(", ", recipe.Ingredients))}</p>
                <p><strong>Gör så här:</strong> {E(recipe.Instructions)}</p></details>
                <div class="grid">
                """);

            for (var i = 0; i < images.Count; i++)
            {
                var image = images[i];
                var letter = (char)('A' + i);
                var picture = image.Error is null
                    ? $"""<a href="images/{image.ImageId}.png" target="_blank"><img src="images/{image.ImageId}.png" alt="Bild {letter} för {E(recipe.Title)}" loading="lazy"></a>"""
                    : """<div class="failed">Bilden kunde inte skapas</div>""";
                html.Append($"""<figure data-image="{image.ImageId}"><figcaption>Bild {letter}</figcaption><div class="frame">{picture}</div>""");
                foreach (var criterion in Criteria)
                {
                    html.Append($"""<label>{criterion}<select data-criterion="{criterion}"><option value="">–</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>""");
                }
                html.Append($"""<label class="best"><span>Bäst för receptet</span><input type="radio" name="best-{E(recipe.Id)}" value="{image.ImageId}"></label></figure>""");
            }

            html.Append($"""
                </div>
                <p><label for="note-{E(recipe.Id)}" style="display:block">Kommentar (t.ex. påhittade ingredienser, fel rätt, AI-känsla)</label>
                <textarea id="note-{E(recipe.Id)}" data-note></textarea></p>
                </section>
                """);
        }

        html.Append("""
            <section><h2>Skicka dina bedömningar</h2>
            <p class="kind">Tryck på knappen, och klistra sedan in texten i chatten. Den innehåller bara bildernas slumpade id:n.</p>
            <p><button type="button" id="copy">Kopiera mina bedömningar</button> <span id="status" aria-live="polite"></span></p>
            <textarea id="out" readonly aria-label="Dina bedömningar"></textarea></section>
            </main><script>
            document.querySelectorAll('[data-crop]').forEach(b => b.onclick = () => {
              document.body.className = b.dataset.crop;
              document.querySelectorAll('[data-crop]').forEach(o => o.setAttribute('aria-pressed', o === b));
            });
            document.getElementById('copy').onclick = async () => {
              const result = [...document.querySelectorAll('section[data-recipe]')].map(s => ({
                recipe: s.dataset.recipe,
                best: s.querySelector('input[type=radio]:checked')?.value ?? null,
                note: s.querySelector('[data-note]').value.trim(),
                images: [...s.querySelectorAll('figure')].map(f => ({
                  id: f.dataset.image,
                  scores: Object.fromEntries([...f.querySelectorAll('select')].map(x => [x.dataset.criterion, x.value ? Number(x.value) : null]))
                }))
              }));
              const text = JSON.stringify(result);
              document.getElementById('out').value = text;
              try { await navigator.clipboard.writeText(text); document.getElementById('status').textContent = 'Kopierat.'; }
              catch { document.getElementById('status').textContent = 'Markera texten nedan och kopiera den.'; }
            };
            </script></body></html>
            """);

        return html.ToString();
    }

    private static string E(string text) => WebUtility.HtmlEncode(text);
}

// Opened only after judging: time and cost per provider and variant.
static class Results
{
    public static string Render(IReadOnlyList<KeyEntry> entries)
    {
        var text = new StringBuilder("# Results (open after judging)\n\n| Provider | Variant | Images | Failed | Median s | Max s | Mean USD |\n|---|---|---|---|---|---|---|\n");
        foreach (var group in entries.GroupBy(entry => (entry.Provider, entry.WithScene)).OrderBy(g => g.Key.Provider).ThenBy(g => g.Key.WithScene))
        {
            var ok = group.Where(entry => entry.Error is null).ToList();
            var seconds = ok.Select(entry => entry.Seconds).Order().ToList();
            var median = seconds.Count == 0 ? 0 : seconds[seconds.Count / 2];
            var max = seconds.Count == 0 ? 0 : seconds[^1];
            var cost = ok.Count == 0 ? 0 : ok.Average(entry => entry.CostUsd);
            text.AppendLine($"| {group.Key.Provider} | {(group.Key.WithScene ? "template + Claude scene" : "template")} | {ok.Count} | {group.Count() - ok.Count} | {median:F1} | {max:F1} | {cost:F4} |");
        }

        text.AppendLine("\nTime with the Claude scene includes the Claude call. Failures:\n");
        foreach (var failed in entries.Where(entry => entry.Error is not null))
        {
            text.AppendLine($"- {failed.RecipeId}, {failed.Provider}{(failed.WithScene ? " + scene" : "")}: {failed.Error}");
        }

        return text.ToString();
    }
}
