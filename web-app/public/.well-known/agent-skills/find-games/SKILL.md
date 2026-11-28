---
name: find-games
description: Find upcoming public amateur sports games on hraj.eu by city or sport and link players to the event page.
---

# Find games on hraj.eu

Use `GET https://hraj.eu/api/events` to find up to 50 upcoming public games, sorted by start time. The optional query parameters are `city` (venue city) and `sport` (sport identifier). URL-encode each value. For example, use `https://hraj.eu/api/events?city=Brno&sport=futsal` for futsal in Brno. Anonymous access is supported.

Each result includes the title, sport, date, start time, venue name, city, and event URL. An empty array means there are no matching games. Link to the returned event URL and check its current details before describing availability. Players join or waitlist on the event page.

The same search is available as the `find_games` MCP tool at `https://hraj.eu/api/mcp` over Streamable HTTP and through WebMCP on the site. See `https://hraj.eu/api/openapi.json` for the HTTP API schema. Check Worker availability at `https://hraj.eu/api/status`.
