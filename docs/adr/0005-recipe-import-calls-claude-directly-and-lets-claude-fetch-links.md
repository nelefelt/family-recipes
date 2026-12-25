# Recipe import calls the Claude API directly and lets Claude fetch links

Recipe import sends the photo, or the link, from the API to the Claude API through Anthropic's C# SDK and gets the recipe back as JSON that follows a fixed schema. The browser never talks to Claude, so the API key stays in the API's App Settings (user secrets locally). No Azure resource is added.

For a link, the API sends only the URL and Claude fetches the page with its `web_fetch` tool on Anthropic's servers. The API never fetches a URL a user typed, so there is no server-side request forgery to defend against, and no page size, redirect or bot-blocking handling of our own.

The model is a setting, `RecipeImport:Model`. The default is picked by running real family recipe photos, including hard ones such as handwriting, through Haiku 5.5, Sonnet 5.6 and Opus 5.6, judged on correctness and wait time rather than price. At a family's volume every option costs a few kronor a month.

The import photo is used for that one request and never stored, not as the recipe image and not anywhere else. A monthly spend limit in the Anthropic Console is the cost guard. There is no quota in the API: only family members on the allowlist can call it.

## Considered Options

- **OpenAI or Google Gemini.** Similar price, image reading and structured JSON, and an official .NET SDK each. Claude was chosen because one integration covers both the cheapest model in the comparison (Haiku 5.5) and the most capable ones. Switching later means replacing one class.
- **Claude through Microsoft Foundry or Azure OpenAI.** Billing would stay in Azure, but both need a new Azure resource.
- **The API fetches the page and reads its schema.org recipe data.** More control and sometimes cheaper, but the API would fetch arbitrary user URLs and need SSRF protection, size and time limits. Claude is needed anyway to translate and convert measures.
