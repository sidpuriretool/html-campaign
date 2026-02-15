# HTML Email Rules

## Layout
- All layouts use `<table>` elements. Never use div, flexbox, or grid for structure.
- Max width: 600px, centered with `align="center"` on outer table.
- Use `cellpadding="0" cellspacing="0" border="0"` on all tables.

## CSS
- All styles must be inline on elements. Many email clients strip `<style>` blocks.
- Exception: include a `<style>` block in `<head>` ONLY for dark mode media queries and responsive breakpoints — these are progressive enhancement.

## Outlook Compatibility
- Use `<!--[if mso]>` conditional comments for Outlook-specific table widths.
- VML backgrounds for Outlook where needed.

## Images
- Always include explicit width and height attributes.
- Use alt text on every image.
- Use absolute URLs for image src.

## Typography
- Font stack: Arial, Helvetica, sans-serif (web-safe only).
- Set font styles inline on every text element.

## Buttons (Bulletproof Pattern)
- CTA buttons must use the table+td+a pattern, not styled `<a>` tags with padding.
- Background color on `<td>`, not on `<a>`.

## Dark Mode
- Include `<meta name="color-scheme" content="light dark">` in `<head>`.
- Add `@media (prefers-color-scheme: dark)` overrides in `<style>` block in `<head>`.
- Use both bgcolor attribute AND background-color inline for fallback.

## Preheader
- Use the hidden span trick: `<span style="display:none;max-height:0;overflow:hidden;">preheader text</span>`
- Follow with whitespace hack to prevent Gmail from pulling body copy.

## Style Guidelines
- Use background colors via `bgcolor` attribute, not CSS background
- Button pattern: nested table with bgcolor, link inside with matching color
- Images: always include width="600" for hero, use style="display:block" to remove gaps
- Spacers: use `<tr><td height="40" style="font-size:0;line-height:0;">&nbsp;</td></tr>`
- Never use borders for visual separation — use whitespace instead
