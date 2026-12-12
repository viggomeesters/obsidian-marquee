// Filling a note template for new titles, free of Obsidian.
// Placeholders in the properties are filled after the YAML is parsed, so a
// value can never change the YAML's structure, whatever characters it holds.

export const TEMPLATE_KEYS = [
	"date",
	"time",
	"title",
	"media",
	"category",
	"creator",
	"folder",
	"folderUrl",
	"parent",
	"parentName",
] as const;
export type TemplateValues = Record<(typeof TEMPLATE_KEYS)[number], string>;

const PLACEHOLDER = /\{\{\s*([A-Za-z]+)\s*\}\}/g;

function isKey(key: string): key is keyof TemplateValues {
	return (TEMPLATE_KEYS as readonly string[]).includes(key);
}

/** Text with every known {{key}} replaced; unknown keys stay as they are. */
export function fillText(text: string, values: TemplateValues): string {
	return text.replace(PLACEHOLDER, (match: string, key: string) =>
		isKey(key) ? values[key] : match,
	);
}

/** A placeholder as a token that is a plain YAML scalar wherever it stands. */
function token(key: string): string {
	return `mqtpl${key}mqtpl`;
}

const TOKEN = /mqtpl([A-Za-z]+)mqtpl/g;

function fillValue(value: unknown, values: TemplateValues): unknown {
	if (typeof value === "string")
		return value.replace(TOKEN, (match: string, key: string) =>
			isKey(key) ? values[key] : match,
		);
	if (Array.isArray(value)) return value.map((v) => fillValue(v, values));
	if (typeof value === "object" && value !== null)
		return Object.fromEntries(
			Object.entries(value).map(([k, v]) => [k, fillValue(v, values)]),
		);
	return value;
}

export interface FilledTemplate {
	/** The template's properties with placeholders filled in, in their order. */
	properties: Record<string, unknown>;
	/** The text after the properties, filled in. */
	body: string;
}

/**
 * Splits a template into filled properties and body. `parse` reads YAML
 * (Obsidian's parseYaml in the plugin); it throws on invalid YAML, which then
 * stops before anything is written.
 */
export function fillTemplate(
	template: string,
	values: TemplateValues,
	parse: (yaml: string) => unknown,
): FilledTemplate {
	const fm = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(template);
	if (!fm) return { properties: {}, body: fillText(template, values) };
	const yaml = fm[1].replace(PLACEHOLDER, (match: string, key: string) =>
		isKey(key) ? token(key) : match,
	);
	const parsed = parse(yaml);
	const properties =
		typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
			? (fillValue(parsed, values) as Record<string, unknown>)
			: {};
	return { properties, body: fillText(template.slice(fm[0].length), values) };
}
